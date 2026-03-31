import React, { useState, useRef, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Animated,
    Alert,
    Vibration,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { AuthService } from '../services/auth';

interface SOSButtonProps {
    lat: number;
    lng: number;
    onSOSTriggered?: (sosData: any) => void;
    onSOSResolved?: () => void;
}

export default function SOSButton({ lat, lng, onSOSTriggered, onSOSResolved }: SOSButtonProps) {
    const { user } = useAuth();
    const [state, setState] = useState<'idle' | 'countdown' | 'active'>('idle');
    const [countdown, setCountdown] = useState(30);
    const [sosData, setSosData] = useState<any>(null);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const pulseAnim = useRef(new Animated.Value(1)).current;
    const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Pulse animation for active state
    useEffect(() => {
        if (state === 'active') {
            const pulse = Animated.loop(
                Animated.sequence([
                    Animated.timing(pulseAnim, { toValue: 1.15, duration: 600, useNativeDriver: true }),
                    Animated.timing(pulseAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
                ])
            );
            pulse.start();
            return () => pulse.stop();
        } else {
            pulseAnim.setValue(1);
        }
    }, [state]);

    // Countdown timer
    useEffect(() => {
        if (state === 'countdown') {
            setCountdown(30);
            timerRef.current = setInterval(() => {
                setCountdown((prev) => {
                    if (prev <= 1) {
                        clearInterval(timerRef.current!);
                        triggerSOS('timer');
                        return 0;
                    }
                    // Vibrate every second during countdown
                    Vibration.vibrate(100);
                    return prev - 1;
                });
            }, 1000);

            return () => {
                if (timerRef.current) clearInterval(timerRef.current);
            };
        }
    }, [state]);

    const triggerSOS = async (type: 'timer' | 'instant') => {
        if (!user) return;
        setState('active');
        Vibration.vibrate([0, 500, 200, 500]); // Alert vibration pattern

        try {
            const response = await AuthService.apiRequest('/api/sos/trigger', {
                method: 'POST',
                body: JSON.stringify({ type, lat, lng }),
            });
            if (!response.ok) {
                throw new Error('Failed to trigger SOS');
            }
            const data = await response.json();
            setSosData(data);
            onSOSTriggered?.(data);
        } catch (error) {
            Alert.alert('Error', 'Failed to trigger SOS. Your contacts were not notified.');
            setState('idle');
        }
    };

    const resolveSOS = async () => {
        if (!user || !sosData) return;

        Alert.alert('End SOS', 'Are you sure you want to end the SOS alert?', [
            { text: 'Keep Active', style: 'cancel' },
            {
                text: 'End SOS',
                style: 'destructive',
                onPress: async () => {
                    try {
                        const res = await AuthService.apiRequest('/api/sos/resolve', {
                            method: 'POST',
                            body: JSON.stringify({ sosEventId: sosData.sosEventId }),
                        });
                        if (!res.ok) {
                            throw new Error('Failed to resolve SOS');
                        }
                    } catch { }
                    setState('idle');
                    setSosData(null);
                    onSOSResolved?.();
                },
            },
        ]);
    };

    const handlePress = () => {
        if (state === 'idle') {
            setState('countdown');
        } else if (state === 'countdown') {
            // Cancel countdown
            if (timerRef.current) clearInterval(timerRef.current);
            setState('idle');
        } else if (state === 'active') {
            resolveSOS();
        }
    };

    const handleLongPress = () => {
        if (state === 'idle') {
            // Instant trigger
            Vibration.vibrate(1000);
            triggerSOS('instant');
        }
    };

    return (
        <View style={styles.container}>
            {/* Countdown ring */}
            {state === 'countdown' && (
                <View style={styles.countdownRing}>
                    <Text style={styles.countdownText}>{countdown}</Text>
                    <Text style={styles.countdownLabel}>Tap to cancel</Text>
                </View>
            )}

            {/* SOS Button */}
            <Animated.View style={[styles.buttonWrapper, { transform: [{ scale: pulseAnim }] }]}>
                <TouchableOpacity
                    style={[
                        styles.button,
                        state === 'countdown' && styles.buttonCountdown,
                        state === 'active' && styles.buttonActive,
                    ]}
                    onPress={handlePress}
                    onLongPress={handleLongPress}
                    delayLongPress={1500}
                    activeOpacity={0.7}
                >
                    <Text style={styles.buttonEmoji}>
                        {state === 'idle' ? '🆘' : state === 'countdown' ? '✋' : '🔴'}
                    </Text>
                    <Text style={styles.buttonText}>
                        {state === 'idle' ? 'SOS' : state === 'countdown' ? 'CANCEL' : 'ACTIVE'}
                    </Text>
                </TouchableOpacity>
            </Animated.View>

            {/* Hint text */}
            {state === 'idle' && (
                <Text style={styles.hint}>Tap for 30s timer · Long press for instant</Text>
            )}
            {state === 'active' && sosData && (
                <Text style={styles.activeHint}>
                    {sosData.notified} contact{sosData.notified !== 1 ? 's' : ''} notified · Tap to end
                </Text>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { alignItems: 'center' },

    // Countdown
    countdownRing: {
        position: 'absolute', top: -60,
        alignItems: 'center',
    },
    countdownText: {
        fontSize: 36, fontWeight: '900', color: '#FF6B6B',
    },
    countdownLabel: {
        fontSize: 11, color: '#888', marginTop: 2,
    },

    // Button
    buttonWrapper: { marginBottom: 8 },
    button: {
        width: 80, height: 80, borderRadius: 40,
        backgroundColor: '#E94560',
        justifyContent: 'center', alignItems: 'center',
        shadowColor: '#E94560', shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.5, shadowRadius: 16, elevation: 10,
    },
    buttonCountdown: {
        backgroundColor: '#FF9800',
        shadowColor: '#FF9800',
    },
    buttonActive: {
        backgroundColor: '#F44336',
        shadowColor: '#F44336',
    },
    buttonEmoji: { fontSize: 28 },
    buttonText: {
        fontSize: 10, fontWeight: '900', color: '#FFF',
        letterSpacing: 1, marginTop: 2,
    },

    // Hints
    hint: {
        fontSize: 10, color: '#666', textAlign: 'center', marginTop: 4,
    },
    activeHint: {
        fontSize: 11, color: '#F44336', fontWeight: '600', textAlign: 'center', marginTop: 4,
    },
});
