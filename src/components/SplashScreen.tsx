import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';

interface SplashScreenProps {
    onFinish: () => void;
}

export default function SplashScreen({ onFinish }: SplashScreenProps) {
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(0.8)).current;
    const subtitleFade = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.sequence([
            // Shield + title entrance
            Animated.parallel([
                Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
                Animated.spring(scaleAnim, { toValue: 1, friction: 4, useNativeDriver: true }),
            ]),
            // Subtitle fade in
            Animated.timing(subtitleFade, { toValue: 1, duration: 400, useNativeDriver: true }),
            // Hold
            Animated.delay(800),
            // Fade everything out
            Animated.timing(fadeAnim, { toValue: 0, duration: 300, useNativeDriver: true }),
        ]).start(() => {
            onFinish();
        });
    }, []);

    return (
        <View style={styles.container}>
            <Animated.View style={[styles.content, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>
                <Text style={styles.shield}>🛡️</Text>
                <Text style={styles.title}>SheGuard</Text>
            </Animated.View>
            <Animated.Text style={[styles.subtitle, { opacity: subtitleFade }]}>
                Your safety companion
            </Animated.Text>
            <Animated.Text style={[styles.tagline, { opacity: subtitleFade }]}>
                Always with you
            </Animated.Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1, backgroundColor: '#0D0D1A',
        justifyContent: 'center', alignItems: 'center',
    },
    content: { alignItems: 'center' },
    shield: { fontSize: 72, marginBottom: 16 },
    title: {
        fontSize: 36, fontWeight: '900', color: '#E94560',
        letterSpacing: 2,
    },
    subtitle: {
        fontSize: 16, color: '#888', marginTop: 12,
        letterSpacing: 0.5,
    },
    tagline: {
        fontSize: 12, color: '#555', marginTop: 6,
        fontStyle: 'italic',
    },
});
