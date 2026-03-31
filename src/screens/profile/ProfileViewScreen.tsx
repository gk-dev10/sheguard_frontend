import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { useAuth } from '../../contexts/AuthContext';
import { AuthService } from '../../services/auth';

interface ProfileData {
    name: string;
    phone: string;
    bloodGroup?: string;
    allergies?: string;
    medications?: string;
}

export default function ProfileViewScreen() {
    const { user, logout } = useAuth();
    const [profile, setProfile] = useState<ProfileData | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        fetchProfile();
    }, []);

    const fetchProfile = async () => {
        if (!user) return;
        try {
            const res = await AuthService.apiRequest('/api/me');
            if (!res.ok) {
                throw new Error('Failed to load profile');
            }
            const doc = await res.json();
            if (doc) {
                setProfile({
                    name: doc.name,
                    phone: doc.phone,
                    bloodGroup: doc.bloodGroup,
                    allergies: doc.allergies,
                    medications: doc.medications,
                });
            }
        } catch (error: any) {
            Alert.alert('Error', 'Failed to load profile');
        } finally {
            setIsLoading(false);
        }
    };

    const handleLogout = () => {
        Alert.alert('Logout', 'Are you sure you want to logout?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Logout', style: 'destructive', onPress: logout },
        ]);
    };

    if (isLoading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#E94560" />
            </View>
        );
    }

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>
            {/* Avatar */}
            <View style={styles.avatarSection}>
                <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                        {profile?.name?.charAt(0)?.toUpperCase() || '?'}
                    </Text>
                </View>
                <Text style={styles.name}>{profile?.name || 'Unknown'}</Text>
                <Text style={styles.email}>{user?.email}</Text>
            </View>

            {/* Info Cards */}
            <View style={styles.cardsSection}>
                <InfoCard icon="📞" label="Phone" value={profile?.phone || 'Not set'} />
                <InfoCard icon="🩸" label="Blood Group" value={profile?.bloodGroup || 'Not set'} />
                <InfoCard icon="⚠️" label="Allergies" value={profile?.allergies || 'None'} />
                <InfoCard icon="💊" label="Medications" value={profile?.medications || 'None'} />
            </View>

            {/* Logout */}
            <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} activeOpacity={0.8}>
                <Text style={styles.logoutText}>Log Out</Text>
            </TouchableOpacity>
        </ScrollView>
    );
}

function InfoCard({ icon, label, value }: { icon: string; label: string; value: string }) {
    return (
        <View style={styles.card}>
            <Text style={styles.cardIcon}>{icon}</Text>
            <View style={styles.cardContent}>
                <Text style={styles.cardLabel}>{label}</Text>
                <Text style={styles.cardValue}>{value}</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0D0D1A' },
    content: { paddingHorizontal: 24, paddingTop: 60, paddingBottom: 40 },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0D0D1A' },

    // Avatar section
    avatarSection: { alignItems: 'center', marginBottom: 32 },
    avatar: {
        width: 88, height: 88, borderRadius: 44,
        backgroundColor: '#E94560', justifyContent: 'center', alignItems: 'center',
        shadowColor: '#E94560', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 12, elevation: 8,
    },
    avatarText: { fontSize: 36, fontWeight: '800', color: '#FFF' },
    name: { fontSize: 24, fontWeight: '800', color: '#FFF', marginTop: 14 },
    email: { fontSize: 14, color: '#888', marginTop: 4 },

    // Info cards
    cardsSection: { marginBottom: 24 },
    card: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: '#1A1A2E', borderRadius: 14,
        padding: 16, marginBottom: 12,
        borderWidth: 1, borderColor: '#2A2A3E',
    },
    cardIcon: { fontSize: 24, marginRight: 14 },
    cardContent: { flex: 1 },
    cardLabel: { fontSize: 12, color: '#888', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 },
    cardValue: { fontSize: 16, color: '#FFF', fontWeight: '600' },

    // Logout
    logoutButton: {
        borderRadius: 12, paddingVertical: 16, alignItems: 'center',
        borderWidth: 1.5, borderColor: '#E94560', marginTop: 8,
    },
    logoutText: { color: '#E94560', fontSize: 16, fontWeight: '700' },
});
