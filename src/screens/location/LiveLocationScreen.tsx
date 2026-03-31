import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ActivityIndicator,
    Alert,
    TouchableOpacity,
} from 'react-native';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';
import { useAuth } from '../../contexts/AuthContext';
import { locationWS } from '../../services/locationWS';
import { AuthService } from '../../services/auth';
import SOSButton from '../../components/SOSButton';

type ContactLocation = {
    userId: string;
    name: string;
    lat: number;
    lng: number;
    accuracy: number;
    timestamp: number;
};

export default function LiveLocationScreen() {
    const { user } = useAuth();
    const webViewRef = useRef<WebView>(null);
    const [myLocation, setMyLocation] = useState<{ lat: number; lng: number } | null>(null);
    const [contactLocations, setContactLocations] = useState<Map<string, ContactLocation>>(new Map());
    const [isLoading, setIsLoading] = useState(true);
    const [userName, setUserName] = useState('');
    const locationSubscription = useRef<Location.LocationSubscription | null>(null);
    const [sosAlert, setSOSAlert] = useState<{ name: string; lat: number; lng: number } | null>(null);

    // Fetch user's name for display
    useEffect(() => {
        if (!user) return;
        (async () => {
            try {
                const res = await AuthService.apiRequest('/api/me');
                if (!res.ok) return;
                const profile = await res.json();
                if (profile?.name) {
                    setUserName(profile.name);
                }
            } catch { }
        })();
    }, [user]);

    // Request location permissions and start tracking
    useEffect(() => {
        let mounted = true;

        (async () => {
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert('Permission Denied', 'Location permission is required for this feature');
                setIsLoading(false);
                return;
            }

            // Get initial position
            const initial = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
            if (mounted) {
                setMyLocation({ lat: initial.coords.latitude, lng: initial.coords.longitude });
                setIsLoading(false);
            }

            // Start watching location
            locationSubscription.current = await Location.watchPositionAsync(
                {
                    accuracy: Location.Accuracy.Balanced,
                    timeInterval: 5000,
                    distanceInterval: 10,
                },
                (loc) => {
                    if (!mounted) return;
                    const { latitude, longitude, accuracy } = loc.coords;
                    setMyLocation({ lat: latitude, lng: longitude });
                    locationWS.sendLocation(latitude, longitude, accuracy || 0);
                }
            );
        })();

        return () => {
            mounted = false;
            if (locationSubscription.current) {
                locationSubscription.current.remove();
            }
        };
    }, []);

    // Connect WebSocket when user is known
    useEffect(() => {
        if (!user || !userName) return;

        void locationWS.connect(user.$id, userName, 'live-location');

        const unsubscribe = locationWS.onMessage((msg) => {
            if (msg.type === 'location_update') {
                setContactLocations((prev) => {
                    const next = new Map(prev);
                    next.set(msg.userId, {
                        userId: msg.userId,
                        name: msg.name || 'Unknown',
                        lat: msg.lat,
                        lng: msg.lng,
                        accuracy: msg.accuracy,
                        timestamp: msg.timestamp,
                    });
                    return next;
                });
            } else if ((msg as any).type === 'sos_alert') {
                const sosMsg = msg as any;
                setSOSAlert({ name: sosMsg.triggerName, lat: sosMsg.lat, lng: sosMsg.lng });
                Alert.alert(
                    '🆘 SOS Alert!',
                    `${sosMsg.triggerName} needs help!`,
                    [{
                        text: 'View on Map', onPress: () => {
                            sendToMap(`flyTo(${sosMsg.lat}, ${sosMsg.lng})`);
                        }
                    }]
                );
            } else if ((msg as any).type === 'sos_resolved') {
                setSOSAlert(null);
            }
        });

        return () => {
            unsubscribe();
            locationWS.disconnect('live-location');
        };
    }, [user, userName]);

    // Send JS command to the WebView map
    const sendToMap = useCallback((js: string) => {
        webViewRef.current?.injectJavaScript(`${js}; true;`);
    }, []);

    // Update map markers whenever locations change
    useEffect(() => {
        if (!myLocation) return;
        sendToMap(`updateMyLocation(${myLocation.lat}, ${myLocation.lng})`);
    }, [myLocation]);

    useEffect(() => {
        const contacts = Array.from(contactLocations.values());
        if (contacts.length > 0) {
            sendToMap(`updateContacts(${JSON.stringify(contacts)})`);
        }
    }, [contactLocations]);

    const centerOnMe = useCallback(() => {
        if (myLocation) {
            sendToMap(`flyTo(${myLocation.lat}, ${myLocation.lng})`);
        }
    }, [myLocation]);

    if (isLoading) {
        return (
            <View style={styles.loading}>
                <ActivityIndicator size="large" color="#E94560" />
                <Text style={styles.loadingText}>Getting your location...</Text>
            </View>
        );
    }

    if (!myLocation) {
        return (
            <View style={styles.loading}>
                <Text style={styles.loadingText}>Unable to get location</Text>
            </View>
        );
    }

    const contactArray = Array.from(contactLocations.values());

    return (
        <View style={styles.container}>
            <WebView
                ref={webViewRef}
                style={styles.map}
                originWhitelist={['*']}
                source={{ html: getMapHTML(myLocation.lat, myLocation.lng) }}
                javaScriptEnabled={true}
                scrollEnabled={false}
                bounces={false}
            />

            {/* Header overlay */}
            <View style={styles.headerOverlay}>
                <Text style={styles.headerTitle}>📍 Live Location</Text>
                <Text style={styles.headerSubtitle}>
                    {contactArray.length} contact{contactArray.length !== 1 ? 's' : ''} online
                </Text>
            </View>

            {/* Center on me button */}
            <TouchableOpacity style={styles.centerBtn} onPress={centerOnMe} activeOpacity={0.8}>
                <Text style={styles.centerBtnText}>◎</Text>
            </TouchableOpacity>

            {/* SOS Button */}
            <View style={styles.sosContainer}>
                <SOSButton
                    lat={myLocation.lat}
                    lng={myLocation.lng}
                    onSOSTriggered={(data) => console.log('SOS triggered:', data)}
                    onSOSResolved={() => console.log('SOS resolved')}
                />
            </View>

            {/* SOS Alert Banner */}
            {sosAlert && (
                <TouchableOpacity
                    style={styles.sosBanner}
                    onPress={() => sendToMap(`flyTo(${sosAlert.lat}, ${sosAlert.lng})`)}
                >
                    <Text style={styles.sosBannerText}>🆘 {sosAlert.name} needs help! Tap to view</Text>
                </TouchableOpacity>
            )}

            {/* Connection status */}
            <View style={[styles.statusDot, locationWS.isConnected ? styles.statusOnline : styles.statusOffline]} />
        </View>
    );
}

// ─── Leaflet + OpenStreetMap HTML ───────────────────────────────────
function getMapHTML(lat: number, lng: number): string {
    return `
<!DOCTYPE html>
<html>
<head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <style>
        * { margin: 0; padding: 0; }
        html, body, #map { width: 100%; height: 100%; }
    </style>
</head>
<body>
<div id="map"></div>
<script>
    // ── Dark tile layer (free) ──
    var darkTiles = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '© OpenStreetMap © CARTO',
        subdomains: 'abcd',
        maxZoom: 19
    });

    var map = L.map('map', {
        center: [${lat}, ${lng}],
        zoom: 15,
        zoomControl: false,
        layers: [darkTiles]
    });

    // ── My location marker (pulsing dot) ──
    var myIcon = L.divIcon({
        className: '',
        html: '<div style="width:28px;height:28px;border-radius:50%;background:rgba(233,69,96,0.25);display:flex;align-items:center;justify-content:center;"><div style="width:14px;height:14px;border-radius:50%;background:#E94560;border:2px solid #fff;"></div></div>',
        iconSize: [28, 28],
        iconAnchor: [14, 14]
    });
    var myMarker = L.marker([${lat}, ${lng}], { icon: myIcon }).addTo(map);

    // ── Contact markers ──
    var contactMarkers = {};

    function createContactIcon(name) {
        var initial = name ? name.charAt(0).toUpperCase() : '?';
        return L.divIcon({
            className: '',
            html: '<div style="text-align:center;">' +
                '<div style="width:36px;height:36px;border-radius:50%;background:#16213E;border:2px solid #E94560;display:flex;align-items:center;justify-content:center;margin:0 auto;">' +
                '<span style="color:#E94560;font-weight:700;font-size:16px;">' + initial + '</span></div>' +
                '<div style="font-size:10px;font-weight:600;color:#fff;background:rgba(22,33,62,0.9);padding:2px 6px;border-radius:4px;margin-top:2px;white-space:nowrap;max-width:70px;overflow:hidden;text-overflow:ellipsis;">' + name + '</div>' +
                '<div style="width:2px;height:8px;background:#E94560;margin:1px auto 0;"></div>' +
                '</div>',
            iconSize: [70, 70],
            iconAnchor: [35, 70]
        });
    }

    // ── Functions called from React Native ──
    function updateMyLocation(lat, lng) {
        myMarker.setLatLng([lat, lng]);
    }

    function updateContacts(contacts) {
        contacts.forEach(function(c) {
            if (contactMarkers[c.userId]) {
                contactMarkers[c.userId].setLatLng([c.lat, c.lng]);
            } else {
                contactMarkers[c.userId] = L.marker([c.lat, c.lng], {
                    icon: createContactIcon(c.name)
                }).addTo(map);
            }
        });
    }

    function flyTo(lat, lng) {
        map.flyTo([lat, lng], 17, { duration: 0.5 });
    }

    function centerOnMarker() {
        var pos = myMarker.getLatLng();
        map.flyTo(pos, 16, { duration: 0.5 });
    }
</script>
</body>
</html>`;
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0D0D1A' },
    map: { flex: 1, backgroundColor: '#0D0D1A' },
    loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0D0D1A' },
    loadingText: { color: '#888', marginTop: 12, fontSize: 14 },

    // Header overlay
    headerOverlay: {
        position: 'absolute', top: 50, left: 20, right: 20,
        backgroundColor: 'rgba(13, 13, 26, 0.85)', borderRadius: 16,
        paddingHorizontal: 20, paddingVertical: 14,
    },
    headerTitle: { fontSize: 18, fontWeight: '800', color: '#FFF' },
    headerSubtitle: { fontSize: 12, color: '#888', marginTop: 2 },

    // Center button
    centerBtn: {
        position: 'absolute', bottom: 140, right: 20,
        width: 48, height: 48, borderRadius: 24,
        backgroundColor: '#16213E', justifyContent: 'center', alignItems: 'center',
        borderWidth: 1, borderColor: '#2A2A3E',
        shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4, elevation: 4,
    },
    centerBtnText: { fontSize: 22, color: '#E94560' },

    // SOS container
    sosContainer: {
        position: 'absolute', bottom: 24, alignSelf: 'center',
    },

    // SOS Alert Banner
    sosBanner: {
        position: 'absolute', top: 110, left: 20, right: 20,
        backgroundColor: 'rgba(244, 67, 54, 0.9)', borderRadius: 12,
        paddingHorizontal: 16, paddingVertical: 12,
    },
    sosBannerText: { color: '#FFF', fontSize: 14, fontWeight: '700', textAlign: 'center' },

    // Status dot
    statusDot: {
        position: 'absolute', top: 58, right: 28,
        width: 8, height: 8, borderRadius: 4,
    },
    statusOnline: { backgroundColor: '#4CAF50' },
    statusOffline: { backgroundColor: '#F44336' },
});
