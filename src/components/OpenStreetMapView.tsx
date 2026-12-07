import React, { useMemo } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';

export type OpenStreetMapMarker = {
  id: string;
  latitude: number;
  longitude: number;
  title: string;
  description?: string;
  priceLabel?: string;
};

type Props = {
  center: { latitude: number; longitude: number };
  markers?: OpenStreetMapMarker[];
  onMarkerPress?: (id: string) => void;
  style?: StyleProp<ViewStyle>;
  zoom?: number;
};

function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export function OpenStreetMapView({ center, markers = [], onMarkerPress, style, zoom = 13 }: Props) {
  const html = useMemo(() => {
    const markerData = markers.filter((marker) => Number.isFinite(marker.latitude) && Number.isFinite(marker.longitude));
    return `<!doctype html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>html,body,#map{height:100%;width:100%;margin:0;padding:0;background:#eef2ef} .leaflet-control-attribution{font-size:9px!important} .price-pin{background:#fff;border:1px solid #c9d8d0;border-radius:16px;padding:5px 9px;box-shadow:0 2px 8px rgba(0,0,0,.16);font:700 12px Arial;color:#193a2a;white-space:nowrap}</style>
</head><body><div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function(){
 const center=${safeJson([center.latitude, center.longitude])};
 const markers=${safeJson(markerData)};
 const map=L.map('map',{zoomControl:true,attributionControl:true}).setView(center,${Math.max(3, Math.min(18, zoom))});
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',crossOrigin:true}).addTo(map);
 function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 markers.forEach(item=>{
   const label=item.priceLabel?'<div class="price-pin">'+esc(item.priceLabel)+'</div>':undefined;
   const marker=label?L.marker([item.latitude,item.longitude],{icon:L.divIcon({className:'',html:label,iconSize:null})}):L.marker([item.latitude,item.longitude]);
   marker.addTo(map).bindPopup('<b>'+esc(item.title)+'</b><br/>'+esc(item.description||''));
   marker.on('click',()=>{if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify({type:'marker',id:item.id}));}});
 });
 if(markers.length>1){const group=L.featureGroup(markers.map(m=>L.marker([m.latitude,m.longitude])));map.fitBounds(group.getBounds().pad(0.18),{maxZoom:15});}
})();
</script></body></html>`;
  }, [center.latitude, center.longitude, markers, zoom]);

  return (
    <WebView
      source={{ html }}
      originWhitelist={['*']}
      javaScriptEnabled
      domStorageEnabled
      cacheEnabled
      cacheMode="LOAD_DEFAULT"
      setSupportMultipleWindows={false}
      userAgent="BookInnMobile/1.0"
      style={style || { flex: 1 }}
      onMessage={(event) => {
        try {
          const message = JSON.parse(event.nativeEvent.data);
          if (message?.type === 'marker' && typeof message.id === 'string') onMarkerPress?.(message.id);
        } catch {
          // Ignore messages that are not marker events.
        }
      }}
    />
  );
}
