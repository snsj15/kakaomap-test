(function () {
  const PLACEHOLDER_KEY = 'YOUR_JAVASCRIPT_KEY';
  const SEARCH_RADIUS = 5000;
  const TOILET_KEYWORDS = ['화장실', '공중화장실', '개방화장실'];
  const mapContainer = document.getElementById('map');
  const gpsBtn = document.getElementById('gps-btn');
  const searchForm = document.getElementById('search-form');
  const addressInput = document.getElementById('address-input');
  const statusEl = document.getElementById('status');

  let map = null;
  let places = null;
  let anchorMarker = null;
  let toiletMarkers = [];
  let openInfoWindow = null;

  function showFatalMessage(message) {
    mapContainer.className = 'map-message';
    mapContainer.textContent = message;
  }

  function setStatus(message) {
    statusEl.textContent = message || '';
  }

  function clearToiletMarkers() {
    toiletMarkers.forEach(function (marker) {
      marker.setMap(null);
    });
    toiletMarkers = [];

    if (openInfoWindow) {
      openInfoWindow.close();
      openInfoWindow = null;
    }
  }

  function setAnchorMarker(position) {
    if (anchorMarker) {
      anchorMarker.setMap(null);
    }

    anchorMarker = new kakao.maps.Marker({
      map: map,
      position: position,
      zIndex: 10,
    });
  }

  function createToiletInfoWindow(place) {
    const address = place.road_address_name || place.address_name || '';
    const content =
      '<div class="infowindow"><strong>' +
      place.place_name +
      '</strong>' +
      address +
      '</div>';

    return new kakao.maps.InfoWindow({
      content: content,
      removable: true,
    });
  }

  function createToiletMarkerImage() {
    const size = new kakao.maps.Size(24, 35);
    const option = { offset: new kakao.maps.Point(12, 35) };
    return new kakao.maps.MarkerImage(
      'https://t1.daumcdn.net/localimg/localimages/07/mapapidoc/markerStar.png',
      size,
      option
    );
  }

  function showToiletMarkers(placesList) {
    clearToiletMarkers();

    const bounds = new kakao.maps.LatLngBounds();
    const markerImage = createToiletMarkerImage();

    if (anchorMarker) {
      bounds.extend(anchorMarker.getPosition());
    }

    placesList.forEach(function (place) {
      const position = new kakao.maps.LatLng(
        Number(place.y),
        Number(place.x)
      );
      const marker = new kakao.maps.Marker({
        map: map,
        position: position,
        image: markerImage,
        title: place.place_name,
      });
      const infoWindow = createToiletInfoWindow(place);

      kakao.maps.event.addListener(marker, 'click', function () {
        if (openInfoWindow) {
          openInfoWindow.close();
        }
        infoWindow.open(map, marker);
        openInfoWindow = infoWindow;
      });

      toiletMarkers.push(marker);
      bounds.extend(position);
    });

    if (placesList.length > 0) {
      map.setBounds(bounds);
    }
  }

  function mergePlaces(lists) {
    const byId = {};

    lists.forEach(function (list) {
      list.forEach(function (place) {
        if (!byId[place.id]) {
          byId[place.id] = place;
        }
      });
    });

    return Object.keys(byId).map(function (id) {
      return byId[id];
    });
  }

  function keywordSearchPromise(keyword, position) {
    return new Promise(function (resolve) {
      places.keywordSearch(
        keyword,
        function (result, status) {
          if (status === kakao.maps.services.Status.OK) {
            resolve(result);
            return;
          }
          resolve([]);
        },
        {
          location: position,
          radius: SEARCH_RADIUS,
          sort: kakao.maps.services.SortBy.DISTANCE,
          size: 15,
        }
      );
    });
  }

  function searchNearbyToilets(position) {
    setStatus('주변 화장실을 검색하는 중...');

    Promise.all(
      TOILET_KEYWORDS.map(function (keyword) {
        return keywordSearchPromise(keyword, position);
      })
    )
      .then(function (lists) {
        const merged = mergePlaces(lists);

        if (merged.length === 0) {
          clearToiletMarkers();
          setStatus(
            '주변에 검색된 화장실이 없습니다. 다른 위치에서 다시 검색해 보세요.'
          );
          return;
        }

        showToiletMarkers(merged);
        setStatus('주변 화장실 ' + merged.length + '곳을 표시했습니다.');
      })
      .catch(function (error) {
        console.error(error);
        clearToiletMarkers();
        setStatus('화장실 검색에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      });
  }

  function setAnchorAndSearch(lat, lng, statusMessage) {
    const position = new kakao.maps.LatLng(Number(lat), Number(lng));
    map.setCenter(position);
    map.setLevel(5);
    setAnchorMarker(position);
    setStatus(statusMessage || '위치를 설정했습니다.');
    searchNearbyToilets(position);
  }

  function handleGpsClick() {
    if (!navigator.geolocation) {
      setStatus('이 브라우저에서는 현재 위치를 지원하지 않습니다.');
      return;
    }

    gpsBtn.disabled = true;
    setStatus('현재 위치를 확인하는 중...');

    navigator.geolocation.getCurrentPosition(
      function (pos) {
        gpsBtn.disabled = false;
        setAnchorAndSearch(
          pos.coords.latitude,
          pos.coords.longitude,
          '현재 위치를 기준으로 검색합니다.'
        );
      },
      function (error) {
        gpsBtn.disabled = false;
        console.error(error);
        setStatus(
          '현재 위치를 가져오지 못했습니다. 브라우저 위치 권한을 허용해 주세요.'
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
      }
    );
  }

  function handleAddressSearch(event) {
    event.preventDefault();

    const query = addressInput.value.trim();
    if (!query) {
      setStatus('주소 또는 장소를 입력해 주세요.');
      return;
    }

    setStatus('"' + query + '" 검색 중...');

    places.keywordSearch(query, function (result, status) {
      if (status === kakao.maps.services.Status.OK && result.length > 0) {
        const place = result[0];
        setAnchorAndSearch(
          place.y,
          place.x,
          '"' + place.place_name + '" 주변 화장실을 검색합니다.'
        );
        return;
      }

      if (status === kakao.maps.services.Status.ZERO_RESULT) {
        setStatus('검색 결과가 없습니다. 다른 주소나 장소를 입력해 주세요.');
        return;
      }

      setStatus('주소 검색에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    });
  }

  function bindControls() {
    gpsBtn.addEventListener('click', handleGpsClick);
    searchForm.addEventListener('submit', handleAddressSearch);
  }

  function initMap() {
    kakao.maps.load(function () {
      map = new kakao.maps.Map(mapContainer, {
        center: new kakao.maps.LatLng(37.5665, 126.978),
        level: 3,
      });

      places = new kakao.maps.services.Places(map);
      bindControls();
      setStatus('현재 위치 또는 주소 검색으로 주변 화장실을 찾아보세요.');
    });
  }

  function loadKakaoSdk() {
    if (!KAKAO_MAP_APP_KEY || KAKAO_MAP_APP_KEY === PLACEHOLDER_KEY) {
      const message = 'config.js에 카카오 JavaScript 키를 설정해 주세요.';
      console.error(message);
      showFatalMessage(message);
      return;
    }

    const script = document.createElement('script');
    script.src =
      'https://dapi.kakao.com/v2/maps/sdk.js?appkey=' +
      encodeURIComponent(KAKAO_MAP_APP_KEY) +
      '&autoload=false&libraries=services';
    script.async = true;
    script.onload = initMap;
    script.onerror = function () {
      const message = '카카오 지도 SDK를 불러오지 못했습니다.';
      console.error(message);
      showFatalMessage(message);
    };
    document.head.appendChild(script);
  }

  loadKakaoSdk();
})();
