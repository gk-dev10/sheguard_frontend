import React from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { useEffect, useRef } from 'react';

interface SkeletonProps {
    width: number | string;
    height: number;
    borderRadius?: number;
    style?: any;
}

export function Skeleton({ width, height, borderRadius = 8, style }: SkeletonProps) {
    const shimmerAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const animation = Animated.loop(
            Animated.sequence([
                Animated.timing(shimmerAnim, { toValue: 1, duration: 1000, useNativeDriver: true }),
                Animated.timing(shimmerAnim, { toValue: 0, duration: 1000, useNativeDriver: true }),
            ])
        );
        animation.start();
        return () => animation.stop();
    }, []);

    const opacity = shimmerAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0.3, 0.7],
    });

    return (
        <Animated.View
            style={[
                { width: width as any, height, borderRadius, backgroundColor: '#2A2A3E', opacity },
                style,
            ]}
        />
    );
}

export function ProfileSkeleton() {
    return (
        <View style={skStyles.container}>
            <Skeleton width={88} height={88} borderRadius={44} style={{ alignSelf: 'center' }} />
            <Skeleton width={160} height={24} style={{ alignSelf: 'center', marginTop: 14 }} />
            <Skeleton width={200} height={14} style={{ alignSelf: 'center', marginTop: 8 }} />
            <View style={{ marginTop: 24 }}>
                {[1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} width="100%" height={60} borderRadius={14} style={{ marginBottom: 12 }} />
                ))}
            </View>
        </View>
    );
}

export function ContactListSkeleton() {
    return (
        <View style={skStyles.listContainer}>
            {[1, 2, 3, 4, 5].map((i) => (
                <View key={i} style={skStyles.contactRow}>
                    <Skeleton width={44} height={44} borderRadius={22} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                        <Skeleton width={120} height={16} />
                        <Skeleton width={80} height={12} style={{ marginTop: 6 }} />
                    </View>
                    <Skeleton width={70} height={28} borderRadius={14} />
                </View>
            ))}
        </View>
    );
}

const skStyles = StyleSheet.create({
    container: { padding: 24 },
    listContainer: { padding: 16 },
    contactRow: {
        flexDirection: 'row', alignItems: 'center',
        padding: 14, marginBottom: 10,
        backgroundColor: '#1A1A2E', borderRadius: 14,
    },
});
