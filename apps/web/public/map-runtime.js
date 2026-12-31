/* Shared map surface for the website and the iOS Kakao WebView. No auth tokens enter this page. */
(() => {
  const config = JSON.parse(document.getElementById('map-config').textContent);
  const status = document.getElementById('status');
  let map;
  let overlays = [];
  let payload = { points: [], paths: [] };
  let tracker;
  let selected;
  let markers = [];
  let markerLayout;
  function clearMarkers() {
    for (const marker of markers) marker.setMap(null);
    markers = [];
    markerLayout = undefined;
  }
  // Compare actual screen positions after the SDK fits or zooms the map.
  // Keep the true coordinates even for several places in a single building.
  function drawMarkers() {
    if (config.provider !== 'KAKAO' || !map || !payload.points.length) return;
    const sdk = window.kakao.maps;
    const projection = map.getProjection?.();
    const groups = [];
    const order = payload.points.map((_, index) => index);
    if (payload.focus >= 0) order.unshift(...order.splice(payload.focus, 1));
    for (const index of order) {
      const point = payload.points[index];
      const position = new sdk.LatLng(point.latitude, point.longitude);
      const pixel = projection?.containerPointFromCoords?.(position);
      const group =
        payload.selectable &&
        groups.find((other) =>
          pixel && other.pixel
            ? Math.hypot(pixel.x - other.pixel.x, pixel.y - other.pixel.y) < 44
            : point.latitude === other.point.latitude &&
              point.longitude === other.point.longitude
        );
      if (group) group.indices.push(index);
      else groups.push({ point, position, pixel, indices: [index] });
    }
    const signature = JSON.stringify(groups.map(({ indices }) => indices));
    if (markerLayout === signature) return;
    clearMarkers();
    markerLayout = signature;
    for (const { point, position, indices } of groups) {
      const index = indices[0];
      const active = index === payload.focus;
      const content = document.createElement('div');
      content.className = 'pin';
      const number = Number.isInteger(point.number) ? point.number : index + 1;
      content.textContent =
        indices.length > 1 && !active ? indices.length + '곳' : String(number);
      content.title = indices.map((i) => payload.points[i].name).join(', ');
      if (payload.selectable) {
        content.setAttribute?.('role', 'button');
        content.setAttribute?.('aria-label', content.title);
        content.tabIndex = 0;
        content.style &&
          Object.assign(content.style, {
            cursor: 'pointer',
            width: '38px',
            height: '38px',
            backgroundColor: active ? '#C94720' : '#121313',
            borderRadius: indices.length > 1 ? '14px' : '50%',
          });
        content.onclick = () => notify('PATHTRIP_MAP_SELECT', { indices });
        content.onkeydown = (e) => {
          if (e.key === 'Enter' || e.key === ' ') content.onclick();
        };
      }
      markers.push(
        new sdk.CustomOverlay({
          map,
          position,
          content,
          yAnchor: 1,
          clickable: payload.selectable,
          zIndex: active ? 15 : 1,
        })
      );
    }
  }
  function showSelection(position) {
    selected?.setMap(null);
    selected = undefined;
    if (!position) return;
    const content = document.createElement('div');
    content.className = 'selected-pin';
    selected = new window.kakao.maps.CustomOverlay({
      map,
      position,
      content,
      yAnchor: 1,
      zIndex: 40,
    });
  }
  function track(position) {
    if (!map || config.provider !== 'KAKAO') return;
    if (!position) {
      tracker?.setMap(null);
      tracker = undefined;
      return;
    }
    const sdk = window.kakao.maps;
    const center = new sdk.LatLng(position.latitude, position.longitude);
    if (!tracker) {
      const content = document.createElement('div');
      content.className = 'gps';
      content.title = '내 위치';
      tracker = new sdk.CustomOverlay({
        map,
        content,
        position: center,
        zIndex: 20,
      });
      map.setLevel(3);
    } else tracker.setPosition(center);
    map.setCenter(center);
  }
  function validLocation(point) {
    return (
      point &&
      Number.isFinite(point.latitude) &&
      Math.abs(point.latitude) <= 90 &&
      Number.isFinite(point.longitude) &&
      Math.abs(point.longitude) <= 180
    );
  }
  let googleMarker;
  const notify = (type, extra) => {
    const message = { type, ...extra };
    window.parent.postMessage(message, window.location.origin);
    window.ReactNativeWebView?.postMessage(JSON.stringify(message));
  };
  // Listen in capture phase inside the frame. Do not claim the SDK's pan and zoom gestures.
  let pending;
  function cancelHold() {
    if (pending) clearTimeout(pending.timer);
    pending = undefined;
  }
  const camera = () => {
    if (config.provider !== 'KAKAO' || !map?.getCenter) return undefined;
    const center = map.getCenter();
    return {
      latitude: center.getLat(),
      longitude: center.getLng(),
      level: map.getLevel(),
    };
  };
  document.addEventListener(
    'pointerdown',
    (event) => {
      cancelHold();
      if (!map || payload.picking || event.button !== 0 || !event.isPrimary)
        return;
      pending = {
        x: event.clientX,
        y: event.clientY,
        timer: setTimeout(() => {
          pending = undefined;
          notify('PATHTRIP_MAP_EXPAND', { camera: camera() });
        }, 500),
      };
    },
    true
  );
  document.addEventListener(
    'pointermove',
    (event) => {
      if (
        pending &&
        Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > 10
      )
        cancelHold();
    },
    true
  );
  for (const name of [
    'pointerup',
    'pointercancel',
    'pointerleave',
    'visibilitychange',
  ])
    document.addEventListener(name, cancelHold, true);
  window.addEventListener('blur', cancelHold);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') notify('PATHTRIP_MAP_CLOSE');
  });
  window.addEventListener('resize', () => {
    if (!map || config.provider !== 'KAKAO') return;
    const center = map.getCenter();
    map.relayout();
    map.setCenter(center);
  });
  const fail = (
    message = '지도를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'
  ) => {
    status.textContent = message;
    status.hidden = false;
    if (!window.ReactNativeWebView && config.key && !config.disabledMessage) {
      const retry = document.createElement('button');
      retry.textContent = '다시 불러오기';
      retry.onclick = () => window.location.reload();
      status.appendChild(retry);
    }
    notify('PATHTRIP_MAP_ERROR');
  };
  function render() {
    if (!map) return;
    clearMarkers();
    overlays.forEach((overlay) => {
      if (typeof overlay.setMap === 'function') overlay.setMap(null);
      else overlay.map = null;
    });
    overlays = [];
    const points = payload.points;
    if (!points.length && !payload.picking) {
      showSelection(null);
      return;
    }
    if (config.provider === 'KAKAO') {
      const sdk = window.kakao.maps;
      if (payload.picking) {
        const point = payload.initialPin;
        showSelection(
          validLocation(point)
            ? new sdk.LatLng(point.latitude, point.longitude)
            : null
        );
      } else showSelection(null);
      const bounds = new sdk.LatLngBounds();
      const path = points.map(
        (point) => new sdk.LatLng(point.latitude, point.longitude)
      );
      path.forEach((position) => bounds.extend(position));
      drawMarkers();
      for (const line of payload.paths) {
        const shape = line.map(([lng, lat]) => new sdk.LatLng(lat, lng));
        shape.forEach((p) => bounds.extend(p));
        overlays.push(
          new sdk.Polyline({
            map,
            path: shape,
            strokeWeight: 5,
            strokeColor: '#E35529',
            strokeOpacity: 0.92,
            strokeStyle: 'solid',
          })
        );
      }
      if (tracker) return;
      if (payload.focus >= 0) {
        map.setLevel(3);
        map.setCenter(path[payload.focus]);
        return;
      }
      const view = payload.camera;
      if (
        validLocation(view) &&
        Number.isInteger(view.level) &&
        view.level >= 1 &&
        view.level <= 14
      ) {
        map.setLevel(view.level);
        map.setCenter(new sdk.LatLng(view.latitude, view.longitude));
        return;
      }
      if (!path.length) return;
      if (
        !payload.paths.length &&
        points.every(
          (point) =>
            point.latitude === points[0].latitude &&
            point.longitude === points[0].longitude
        )
      ) {
        map.setLevel(4);
        map.setCenter(path[0]);
      } else {
        // Reserve the top controls plus the full height of the bottom-anchored numbered markers.
        // The pin picker has no controls over its map.
        const top = payload.picking ? 45 : 112;
        map.setBounds(bounds, top, 35, 40, 35);
      }
    } else {
      const sdk = window.google.maps;
      const bounds = new sdk.LatLngBounds();
      const path = points.map((point) => ({
        lat: point.latitude,
        lng: point.longitude,
      }));
      path.forEach((position, index) => {
        bounds.extend(position);
        const content = document.createElement('div');
        content.className = 'pin';
        content.textContent = String(index + 1);
        overlays.push(
          new googleMarker({
            map,
            position,
            content,
            title: points[index].name,
          })
        );
      });
      for (const line of payload.paths) {
        const shape = line.map(([lng, lat]) => ({ lat, lng }));
        shape.forEach((p) => bounds.extend(p));
        overlays.push(
          new sdk.Polyline({
            map,
            path: shape,
            strokeColor: '#E35529',
            strokeOpacity: 0.95,
            strokeWeight: 5,
          })
        );
      }
      if (path.length === 1 && !payload.paths.length) {
        map.setCenter(path[0]);
        map.setZoom(13);
      } else map.fitBounds(bounds, 45);
    }
  }
  function receive(event) {
    // Browser frames only accept their own same-origin parent. RN postMessage has no source.
    if (
      event.source &&
      (event.source !== window.parent ||
        event.origin !== window.location.origin)
    )
      return;
    let data;
    try {
      data =
        typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
    } catch {
      return;
    }
    if (data?.type === 'PATHTRIP_MAP_POSITION') {
      if (data.position === null || validLocation(data.position))
        track(data.position);
      return;
    }
    if (
      data?.type !== 'PATHTRIP_MAP_DATA' ||
      !Array.isArray(data.points) ||
      data.points.length > 500
    )
      return;
    if (
      !data.points.every(
        (point) => validLocation(point) && typeof point.name === 'string'
      )
    )
      return;
    const paths = data.paths ?? [];
    if (
      !Array.isArray(paths) ||
      paths.length > 500 ||
      !paths.every(
        (line) =>
          Array.isArray(line) &&
          line.length >= 2 &&
          line.every(
            (p) =>
              Array.isArray(p) &&
              p.length === 2 &&
              validLocation({ longitude: p[0], latitude: p[1] })
          )
      )
    )
      return;
    const selectable = data.selectable === true && !data.picking && !tracker;
    payload = {
      points: data.points,
      selectable,
      focus:
        selectable &&
        Number.isInteger(data.focus) &&
        data.focus >= 0 &&
        data.focus < data.points.length
          ? data.focus
          : -1,
      paths,
      camera: data.camera,
      initialPin: data.initialPin,
      picking:
        data.picking === true &&
        config.provider === 'KAKAO' &&
        config.destination === 'DOMESTIC',
    };
    try {
      render();
    } catch {
      fail();
    }
  }
  window.addEventListener('message', receive);
  document.addEventListener('message', receive);
  const timeout = setTimeout(() => fail(), 15000);
  async function ready() {
    try {
      const overseas = config.destination === 'INTERNATIONAL';
      if (config.provider === 'KAKAO') {
        map = new window.kakao.maps.Map(document.getElementById('map'), {
          center: new window.kakao.maps.LatLng(36.2, 127.8),
          level: 13,
        });
        window.kakao.maps.event?.addListener(map, 'idle', () => {
          if (payload.selectable) drawMarkers();
          if (!tracker) notify('PATHTRIP_MAP_CAMERA', { camera: camera() });
        });
        window.kakao.maps.event?.addListener(map, 'click', ({ latLng }) => {
          if (!payload.picking || tracker) return;
          const point = {
            latitude: latLng.getLat(),
            longitude: latLng.getLng(),
          };
          if (!validLocation(point)) return;
          showSelection(latLng);
          notify('PATHTRIP_MAP_PIN', { point });
        });
      } else {
        const { AdvancedMarkerElement } =
          await window.google.maps.importLibrary('marker');
        googleMarker = AdvancedMarkerElement;
        map = new window.google.maps.Map(document.getElementById('map'), {
          center: overseas ? { lat: 20, lng: 0 } : { lat: 36.2, lng: 127.8 },
          zoom: overseas ? 2 : 7,
          mapId: config.mapId,
          disableDefaultUI: true,
          zoomControl: true,
          gestureHandling: 'greedy',
        });
      }
      clearTimeout(timeout);
      status.hidden = true;
      render();
      notify('PATHTRIP_MAP_READY');
    } catch {
      clearTimeout(timeout);
      fail();
    }
  }
  window.gm_authFailure = () => {
    clearTimeout(timeout);
    fail();
  };
  if (config.disabledMessage) {
    clearTimeout(timeout);
    fail(config.disabledMessage);
    return;
  }
  if (!config.key) {
    clearTimeout(timeout);
    fail(
      `${config.provider === 'KAKAO' ? '카카오맵' : 'Google Maps'} 연결을 준비 중이에요. 장소 목록은 계속 이용할 수 있어요.`
    );
    return;
  }
  const script = document.createElement('script');
  script.async = true;
  script.onerror = () => {
    clearTimeout(timeout);
    fail();
  };
  if (config.provider === 'KAKAO') {
    // A local HTTP page can make the SDK choose HTTP for its own scripts and
    // tiles. Apply the policy after this local runtime loads, before the SDK.
    if (window.location.protocol === 'http:') {
      const policy = document.createElement('meta');
      policy.httpEquiv = 'Content-Security-Policy';
      policy.content = 'upgrade-insecure-requests';
      document.head.appendChild(policy);
    }
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(config.key)}&autoload=false`;
    script.onload = () => {
      if (!window.kakao?.maps) {
        clearTimeout(timeout);
        fail();
        return;
      }
      window.kakao.maps.load(ready);
    };
  } else {
    window.pathtripGoogleReady = ready;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(config.key)}&loading=async&callback=pathtripGoogleReady&v=weekly`;
  }
  document.head.appendChild(script);
})();
