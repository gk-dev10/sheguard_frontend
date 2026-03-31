import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';

interface ErrorStateProps {
    icon?: string;
    title?: string;
    message?: string;
    onRetry?: () => void;
}

export default function ErrorState({
    icon = '⚠️',
    title = 'Something went wrong',
    message = 'Please try again later',
    onRetry,
}: ErrorStateProps) {
    return (
        <View style={styles.container}>
            <Text style={styles.icon}>{icon}</Text>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.message}>{message}</Text>
            {onRetry && (
                <TouchableOpacity style={styles.retryBtn} onPress={onRetry} activeOpacity={0.8}>
                    <Text style={styles.retryText}>Try Again</Text>
                </TouchableOpacity>
            )}
        </View>
    );
}

export function OfflineState({ onRetry }: { onRetry?: () => void }) {
    return (
        <ErrorState
            icon="📡"
            title="You're offline"
            message="Check your internet connection and try again"
            onRetry={onRetry}
        />
    );
}

export function EmptyState({
    icon = '📭',
    title = 'Nothing here yet',
    message = '',
}: { icon?: string; title?: string; message?: string }) {
    return (
        <View style={styles.container}>
            <Text style={styles.icon}>{icon}</Text>
            <Text style={styles.title}>{title}</Text>
            {message ? <Text style={styles.message}>{message}</Text> : null}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1, justifyContent: 'center', alignItems: 'center',
        paddingHorizontal: 40, paddingVertical: 60,
    },
    icon: { fontSize: 48, marginBottom: 16 },
    title: { fontSize: 18, fontWeight: '700', color: '#FFF', textAlign: 'center' },
    message: { fontSize: 14, color: '#888', textAlign: 'center', marginTop: 6, lineHeight: 20 },
    retryBtn: {
        marginTop: 20, paddingHorizontal: 28, paddingVertical: 12,
        backgroundColor: '#E94560', borderRadius: 10,
    },
    retryText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
});
