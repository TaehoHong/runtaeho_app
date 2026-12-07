import React, { useMemo, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import MapView, {
  Marker,
  Polyline,
  PROVIDER_GOOGLE,
  type LatLng,
  type Region,
} from 'react-native-maps';
import { useAppLanguage, useAppTranslation } from '~/i18n';
import { Text } from '~/shared/components/typography';
import { GREY } from '~/shared/styles';
import type { Location } from '../../models/Location';
import { getRouteCoordinates, getRouteRegion } from '../../utils/routeLocations';

const MAP_HERO_HEIGHT = 350;
const ROUTE_MARKER_DOT_SIZE = 16;

interface MapRenderBoundaryState {
  hasError: boolean;
}

class MapRenderBoundary extends React.Component<
  { children: React.ReactNode; onError: () => void },
  MapRenderBoundaryState
> {
  state: MapRenderBoundaryState = { hasError: false };

  static getDerivedStateFromError(): MapRenderBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    console.warn('[RouteMapHero] Map render failed');
    this.props.onError();
  }

  render() {
    if (this.state.hasError) {
      return null;
    }

    return this.props.children;
  }
}

interface RouteMapHeroProps {
  locations: Location[];
  onError: () => void;
}

export function RouteMapHero({ locations, onError }: RouteMapHeroProps) {
  return (
    <MapRenderBoundary onError={onError}>
      <RouteMapContent locations={locations} />
    </MapRenderBoundary>
  );
}

function RouteMapContent({ locations }: Pick<RouteMapHeroProps, 'locations'>) {
  const t = useAppTranslation();
  const language = useAppLanguage();
  const { fontScale } = useWindowDimensions();
  const coordinates = useMemo<LatLng[]>(() => getRouteCoordinates(locations), [locations]);
  const region = useMemo<Region | null>(() => getRouteRegion(locations), [locations]);
  const startCoordinate = coordinates[0];
  const endCoordinate = coordinates[coordinates.length - 1];

  if (!region || !startCoordinate || !endCoordinate || coordinates.length < 2) {
    return null;
  }

  return (
    <View style={styles.mapHero}>
      <MapView
        key={Platform.OS === 'android' ? `${language}-${fontScale}` : 'route-map'}
        style={styles.map}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={region}
        mapType="standard"
        userInterfaceStyle="light"
        scrollEnabled={false}
        zoomEnabled
        zoomControlEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        loadingEnabled
        loadingBackgroundColor="#E7EEE6"
        loadingIndicatorColor="#116B37"
      >
        <Polyline
          coordinates={coordinates}
          strokeColor="#FFFFFF"
          strokeWidth={9}
          lineCap="round"
          lineJoin="round"
        />
        <Polyline
          coordinates={coordinates}
          strokeColor="#116B37"
          strokeWidth={5}
          lineCap="round"
          lineJoin="round"
        />
        <RouteMarker coordinate={startCoordinate} label={t('출발')} />
        <RouteMarker coordinate={endCoordinate} label={t('도착')} />
      </MapView>
    </View>
  );
}

interface RouteMarkerProps {
  coordinate: LatLng;
  label: string;
}

function RouteMarker({ coordinate, label }: RouteMarkerProps) {
  useAppLanguage();
  const [height, setHeight] = useState(0);
  const anchorY =
    Platform.OS === 'android' && height > 0 ? ROUTE_MARKER_DOT_SIZE / 2 / height : 0.18;
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: anchorY }}>
      <View
        style={styles.routeMarker}
        onLayout={
          Platform.OS === 'android'
            ? (event) => setHeight(event.nativeEvent.layout.height)
            : undefined
        }
      >
        <View style={styles.routeMarkerDot} />
        <View style={styles.routeMarkerLabel}>
          <Text style={styles.routeMarkerLabelText}>{label}</Text>
        </View>
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  mapHero: {
    height: MAP_HERO_HEIGHT,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: '#E7EEE6',
  },
  map: {
    ...StyleSheet.absoluteFill,
  },
  routeMarker: {
    alignItems: 'center',
  },
  routeMarkerDot: {
    width: ROUTE_MARKER_DOT_SIZE,
    height: ROUTE_MARKER_DOT_SIZE,
    borderRadius: ROUTE_MARKER_DOT_SIZE / 2,
    borderWidth: 3,
    borderColor: GREY.WHITE,
    backgroundColor: '#116B37',
  },
  routeMarkerLabel: {
    marginTop: 5,
    minWidth: 42,
    minHeight: 24,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GREY.WHITE,
  },
  routeMarkerLabelText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: '#116B37',
  },
});
