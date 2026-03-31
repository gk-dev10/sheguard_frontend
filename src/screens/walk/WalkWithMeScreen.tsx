import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    FlatList,
    Alert,
    ActivityIndicator,
    Animated,
    Vibration,
} from 'react-native';
import { useAuth } from '../../contexts/AuthContext';
import { AuthService } from '../../services/auth';
import { WalkService } from '../../services/walkService';
import { locationWS } from '../../services/locationWS';

type Contact = {
    $id: string;
    contactUserId: string;
    name: string;
    phone: string;
    type: string;
};

type WalkSession = {
    $id?: string;
    walkId?: string;
    requesterId: string;
    accepterId?: string;
    invitedIds: string[];
    status: string;
    startedAt: string;
    role?: string;
    requesterName?: string;
    accepterName?: string;
};

export default function WalkWithMeScreen() {
    const { user } = useAuth();
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [activeWalk, setActiveWalk] = useState<WalkSession | null>(null);
    const [walkDuration, setWalkDuration] = useState(0);
    const [incomingInvite, setIncomingInvite] = useState<{
        walkId: string;
        requesterId: string;
        requesterName: string;
    } | null>(null);

    const pulseAnim = useRef(new Animated.Value(1)).current;
    const durationTimer = useRef<ReturnType<typeof setInterval> | null>(null);

    // ── Load contacts ──
    useEffect(() => {
        if (!user) return;
        loadContacts();
        checkActiveWalk();
    }, [user]);

    const loadContacts = async () => {
        if (!user) return;
        setLoading(true);
        try {
            const res = await AuthService.apiRequest('/api/contacts');
            if (!res.ok) throw new Error('Failed to load contacts');
            const data = await res.json();
            setContacts(data.contacts || []);
        } catch {
            Alert.alert('Error', 'Failed to load contacts');
        }
        setLoading(false);
    };

    const checkActiveWalk = async () => {
        if (!user) return;
        try {
            const data = await WalkService.getActiveWalk();
            if (data.active !== false && data.status) {
                setActiveWalk(data);
                if (data.status === 'active') {
                    startDurationTimer(data.startedAt);
                }
            }
        } catch { }
    };

    // ── Duration timer for active walks ──
    const startDurationTimer = useCallback((startedAt: string) => {
        if (durationTimer.current) clearInterval(durationTimer.current);
        const start = new Date(startedAt).getTime();
        durationTimer.current = setInterval(() => {
            setWalkDuration(Math.floor((Date.now() - start) / 1000));
        }, 1000);
    }, []);

    useEffect(() => {
        return () => {
            if (durationTimer.current) clearInterval(durationTimer.current);
        };
    }, []);

    // ── Pulse animation for active walk ──
    useEffect(() => {
        if (activeWalk?.status === 'active') {
            const pulse = Animated.loop(
                Animated.sequence([
                    Animated.timing(pulseAnim, { toValue: 1.06, duration: 800, useNativeDriver: true }),
                    Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
                ])
            );
            pulse.start();
            return () => pulse.stop();
        } else {
            pulseAnim.setValue(1);
        }
    }, [activeWalk?.status]);

    // ── Listen for WebSocket walk events ──
    useEffect(() => {
        if (user) {
            void locationWS.connect(user.$id, user.name || 'SheGuard User', 'walk-with-me');
        }

        const unsubscribe = locationWS.onMessage((msg: any) => {
            if (msg.type === 'walk_invite') {
                setIncomingInvite({
                    walkId: msg.walkId,
                    requesterId: msg.requesterId,
                    requesterName: msg.requesterName || 'Someone',
                });
                Vibration.vibrate([0, 300, 100, 300]);
            } else if (msg.type === 'walk_accepted') {
                setActiveWalk((prev) => {
                    if (prev) {
                        const updated = {
                            ...prev,
                            status: 'active',
                            accepterId: msg.accepterId,
                            accepterName: msg.accepterName,
                        };
                        startDurationTimer(prev.startedAt);
                        return updated;
                    }
                    return prev;
                });
                Vibration.vibrate(200);
                Alert.alert('✅ Walk Accepted', `${msg.accepterName || 'Someone'} is now walking with you!`);
            } else if (msg.type === 'walk_rejected') {
                if (msg.newStatus === 'cancelled') {
                    setActiveWalk(null);
                    if (durationTimer.current) clearInterval(durationTimer.current);
                    Alert.alert('Walk Declined', 'All invited contacts declined the walk.');
                }
            } else if (msg.type === 'walk_completed') {
                setActiveWalk(null);
                if (durationTimer.current) clearInterval(durationTimer.current);
                setWalkDuration(0);
                Alert.alert('🏁 Walk Completed', `${msg.completerName || 'Your contact'} has arrived safely!`);
            } else if (msg.type === 'walk_cancelled') {
                setActiveWalk(null);
                setIncomingInvite(null);
                if (durationTimer.current) clearInterval(durationTimer.current);
                setWalkDuration(0);
                Alert.alert('Walk Cancelled', `${msg.cancellerName || 'Someone'} cancelled the walk.`);
            }
        });

        return () => {
            unsubscribe();
            locationWS.disconnect('walk-with-me');
        };
    }, [startDurationTimer, user]);

    // ── Actions ──
    const toggleContact = (contactUserId: string) => {
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(contactUserId)) {
                next.delete(contactUserId);
            } else {
                next.add(contactUserId);
            }
            return next;
        });
    };

    const startWalk = async () => {
        if (!user || selected.size === 0) return;
        setSending(true);
        try {
            const data = await WalkService.inviteWalk(Array.from(selected));
            setActiveWalk({
                walkId: data.walkId,
                requesterId: user.$id,
                invitedIds: Array.from(selected),
                status: 'pending',
                startedAt: new Date().toISOString(),
                role: 'requester',
            });
            setSelected(new Set());
        } catch {
            Alert.alert('Error', 'Failed to start walk session');
        }
        setSending(false);
    };

    const handleAcceptInvite = async () => {
        if (!user || !incomingInvite) return;
        try {
            await WalkService.acceptWalk(incomingInvite.walkId);
            setActiveWalk({
                walkId: incomingInvite.walkId,
                requesterId: incomingInvite.requesterId,
                accepterId: user.$id,
                invitedIds: [],
                status: 'active',
                startedAt: new Date().toISOString(),
                role: 'accepter',
                requesterName: incomingInvite.requesterName,
            });
            startDurationTimer(new Date().toISOString());
            setIncomingInvite(null);
        } catch {
            Alert.alert('Error', 'Failed to accept walk');
        }
    };

    const handleRejectInvite = async () => {
        if (!user || !incomingInvite) return;
        try {
            await WalkService.rejectWalk(incomingInvite.walkId);
            setIncomingInvite(null);
        } catch {
            Alert.alert('Error', 'Failed to reject walk');
        }
    };

    const handleComplete = async () => {
        if (!user || !activeWalk) return;
        const walkId = activeWalk.$id || activeWalk.walkId || '';
        Alert.alert('Arrived Safely?', 'Mark this walk as completed?', [
            { text: 'Not yet', style: 'cancel' },
            {
                text: "I've Arrived",
                onPress: async () => {
                    try {
                        await WalkService.completeWalk(walkId);
                        setActiveWalk(null);
                        if (durationTimer.current) clearInterval(durationTimer.current);
                        setWalkDuration(0);
                    } catch {
                        Alert.alert('Error', 'Failed to mark walk as complete');
                    }
                },
            },
        ]);
    };

    const handleCancel = async () => {
        if (!user || !activeWalk) return;
        const walkId = activeWalk.$id || activeWalk.walkId || '';
        Alert.alert('Cancel Walk?', 'This will end the walk session.', [
            { text: 'Keep Walking', style: 'cancel' },
            {
                text: 'Cancel Walk',
                style: 'destructive',
                onPress: async () => {
                    try {
                        await WalkService.cancelWalk(walkId);
                        setActiveWalk(null);
                        if (durationTimer.current) clearInterval(durationTimer.current);
                        setWalkDuration(0);
                    } catch {
                        Alert.alert('Error', 'Failed to cancel walk');
                    }
                },
            },
        ]);
    };

    // ── Format duration ──
    const formatDuration = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    // ── Render helpers ──
    const renderContact = ({ item }: { item: Contact }) => {
        const isSelected = selected.has(item.contactUserId);
        return (
            <TouchableOpacity
                style={[styles.contactRow, isSelected && styles.contactRowSelected]}
                onPress={() => toggleContact(item.contactUserId)}
                activeOpacity={0.7}
            >
                <View style={[styles.avatar, isSelected && styles.avatarSelected]}>
                    <Text style={styles.avatarText}>
                        {(item.name || '?').charAt(0).toUpperCase()}
                    </Text>
                </View>
                <View style={styles.contactInfo}>
                    <Text style={styles.contactName}>{item.name}</Text>
                    <Text style={styles.contactPhone}>{item.phone}</Text>
                </View>
                <View style={styles.typeBadge}>
                    <Text style={styles.typeBadgeText}>
                        {item.type === 'trusted' ? '⭐' : '👤'}
                    </Text>
                </View>
                <View style={[styles.checkCircle, isSelected && styles.checkCircleActive]}>
                    {isSelected && <Text style={styles.checkMark}>✓</Text>}
                </View>
            </TouchableOpacity>
        );
    };

    // ── Incoming invite banner ──
    if (incomingInvite) {
        return (
            <View style={styles.container}>
                <View style={styles.inviteBanner}>
                    <Text style={styles.inviteEmoji}>🚶</Text>
                    <Text style={styles.inviteTitle}>Walk Invite</Text>
                    <Text style={styles.inviteBody}>
                        {incomingInvite.requesterName} wants you to walk with them
                    </Text>
                    <View style={styles.inviteActions}>
                        <TouchableOpacity
                            style={[styles.inviteBtn, styles.inviteBtnAccept]}
                            onPress={handleAcceptInvite}
                        >
                            <Text style={styles.inviteBtnText}>✅ Accept</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.inviteBtn, styles.inviteBtnReject]}
                            onPress={handleRejectInvite}
                        >
                            <Text style={styles.inviteBtnText}>❌ Decline</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        );
    }

    // ── Active / pending walk view ──
    if (activeWalk) {
        const isPending = activeWalk.status === 'pending';
        const isRequester = activeWalk.role === 'requester';

        return (
            <View style={styles.container}>
                <View style={styles.activeHeader}>
                    <Text style={styles.activeEmoji}>{isPending ? '⏳' : '🚶'}</Text>
                    <Text style={styles.activeTitle}>
                        {isPending ? 'Waiting for Response...' : 'Walk In Progress'}
                    </Text>
                    {!isPending && (
                        <Text style={styles.activeSubtitle}>
                            {isRequester
                                ? `Walking with ${activeWalk.accepterName || 'your contact'}`
                                : `Walking with ${activeWalk.requesterName || 'your contact'}`}
                        </Text>
                    )}
                </View>

                {/* Duration Timer */}
                {!isPending && (
                    <Animated.View style={[styles.timerCard, { transform: [{ scale: pulseAnim }] }]}>
                        <Text style={styles.timerLabel}>Duration</Text>
                        <Text style={styles.timerValue}>{formatDuration(walkDuration)}</Text>
                    </Animated.View>
                )}

                {/* Status Card */}
                <View style={styles.statusCard}>
                    <View style={styles.statusRow}>
                        <View style={[styles.statusDot, isPending ? styles.dotPending : styles.dotActive]} />
                        <Text style={styles.statusText}>
                            {isPending ? 'Pending' : 'Active'}
                        </Text>
                    </View>
                    {isPending && (
                        <Text style={styles.statusHint}>
                            Invited {activeWalk.invitedIds?.length || 0} contact(s)
                        </Text>
                    )}
                </View>

                {/* Action Buttons */}
                <View style={styles.actionRow}>
                    {!isPending && (
                        <TouchableOpacity
                            style={styles.completeBtn}
                            onPress={handleComplete}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.completeBtnEmoji}>🏁</Text>
                            <Text style={styles.completeBtnText}>I've Arrived</Text>
                        </TouchableOpacity>
                    )}
                    <TouchableOpacity
                        style={styles.cancelBtn}
                        onPress={handleCancel}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.cancelBtnText}>
                            {isPending ? '✕ Cancel' : '✕ End Walk'}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    // ── Idle view — contact picker ──
    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <Text style={styles.headerEmoji}>🚶</Text>
                <Text style={styles.headerTitle}>Walk With Me</Text>
                <Text style={styles.headerSubtitle}>
                    Select contacts to accompany your walk
                </Text>
            </View>

            {/* Contact List */}
            {loading ? (
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color="#E94560" />
                    <Text style={styles.loadingText}>Loading contacts...</Text>
                </View>
            ) : contacts.length === 0 ? (
                <View style={styles.emptyContainer}>
                    <Text style={styles.emptyEmoji}>👥</Text>
                    <Text style={styles.emptyText}>No contacts yet</Text>
                    <Text style={styles.emptyHint}>Add contacts from the Contacts tab first</Text>
                </View>
            ) : (
                <FlatList
                    data={contacts}
                    keyExtractor={(item) => item.$id}
                    renderItem={renderContact}
                    contentContainerStyle={styles.list}
                    showsVerticalScrollIndicator={false}
                />
            )}

            {/* Start Walk Button */}
            {selected.size > 0 && (
                <TouchableOpacity
                    style={styles.startBtn}
                    onPress={startWalk}
                    activeOpacity={0.8}
                    disabled={sending}
                >
                    {sending ? (
                        <ActivityIndicator color="#FFF" />
                    ) : (
                        <>
                            <Text style={styles.startBtnEmoji}>🚶</Text>
                            <Text style={styles.startBtnText}>
                                Start Walk ({selected.size} invited)
                            </Text>
                        </>
                    )}
                </TouchableOpacity>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0D0D1A',
        paddingTop: 50,
    },

    // ── Header ──
    header: {
        paddingHorizontal: 24,
        marginBottom: 20,
    },
    headerEmoji: { fontSize: 36, marginBottom: 8 },
    headerTitle: {
        fontSize: 28,
        fontWeight: '800',
        color: '#FFFFFF',
        letterSpacing: -0.5,
    },
    headerSubtitle: {
        fontSize: 14,
        color: '#888',
        marginTop: 4,
    },

    // ── Loading ──
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingText: {
        color: '#888',
        marginTop: 12,
        fontSize: 14,
    },

    // ── Empty ──
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 40,
    },
    emptyEmoji: { fontSize: 48, marginBottom: 16 },
    emptyText: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFF',
    },
    emptyHint: {
        fontSize: 13,
        color: '#666',
        marginTop: 8,
        textAlign: 'center',
    },

    // ── Contact List ──
    list: {
        paddingHorizontal: 16,
        paddingBottom: 100,
    },
    contactRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#16213E',
        borderRadius: 16,
        padding: 16,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: '#1A1A2E',
    },
    contactRowSelected: {
        borderColor: '#E94560',
        backgroundColor: 'rgba(233, 69, 96, 0.08)',
    },
    avatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#1A1A2E',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    avatarSelected: {
        backgroundColor: 'rgba(233, 69, 96, 0.2)',
    },
    avatarText: {
        fontSize: 18,
        fontWeight: '700',
        color: '#E94560',
    },
    contactInfo: {
        flex: 1,
    },
    contactName: {
        fontSize: 16,
        fontWeight: '700',
        color: '#FFF',
    },
    contactPhone: {
        fontSize: 12,
        color: '#888',
        marginTop: 2,
    },
    typeBadge: {
        marginRight: 12,
    },
    typeBadgeText: {
        fontSize: 16,
    },
    checkCircle: {
        width: 26,
        height: 26,
        borderRadius: 13,
        borderWidth: 2,
        borderColor: '#333',
        justifyContent: 'center',
        alignItems: 'center',
    },
    checkCircleActive: {
        borderColor: '#E94560',
        backgroundColor: '#E94560',
    },
    checkMark: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '700',
    },

    // ── Start Button ──
    startBtn: {
        position: 'absolute',
        bottom: 24,
        left: 24,
        right: 24,
        backgroundColor: '#E94560',
        borderRadius: 20,
        paddingVertical: 18,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#E94560',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.4,
        shadowRadius: 16,
        elevation: 8,
    },
    startBtnEmoji: {
        fontSize: 20,
        marginRight: 10,
    },
    startBtnText: {
        fontSize: 16,
        fontWeight: '800',
        color: '#FFF',
        letterSpacing: 0.5,
    },

    // ── Invite Banner ──
    inviteBanner: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 40,
    },
    inviteEmoji: { fontSize: 64, marginBottom: 20 },
    inviteTitle: {
        fontSize: 24,
        fontWeight: '800',
        color: '#FFF',
        marginBottom: 8,
    },
    inviteBody: {
        fontSize: 16,
        color: '#AAA',
        textAlign: 'center',
        marginBottom: 32,
        lineHeight: 24,
    },
    inviteActions: {
        flexDirection: 'row',
        gap: 16,
    },
    inviteBtn: {
        paddingHorizontal: 28,
        paddingVertical: 14,
        borderRadius: 16,
    },
    inviteBtnAccept: {
        backgroundColor: '#2ECC71',
    },
    inviteBtnReject: {
        backgroundColor: '#E74C3C',
    },
    inviteBtnText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#FFF',
    },

    // ── Active Walk View ──
    activeHeader: {
        alignItems: 'center',
        paddingHorizontal: 24,
        marginBottom: 32,
    },
    activeEmoji: { fontSize: 56, marginBottom: 16 },
    activeTitle: {
        fontSize: 24,
        fontWeight: '800',
        color: '#FFF',
    },
    activeSubtitle: {
        fontSize: 14,
        color: '#AAA',
        marginTop: 6,
    },

    // ── Timer Card ──
    timerCard: {
        alignSelf: 'center',
        backgroundColor: '#16213E',
        borderRadius: 24,
        paddingHorizontal: 48,
        paddingVertical: 28,
        alignItems: 'center',
        marginBottom: 24,
        borderWidth: 1,
        borderColor: 'rgba(233, 69, 96, 0.3)',
    },
    timerLabel: {
        fontSize: 12,
        color: '#888',
        fontWeight: '600',
        letterSpacing: 2,
        textTransform: 'uppercase',
        marginBottom: 8,
    },
    timerValue: {
        fontSize: 48,
        fontWeight: '200',
        color: '#E94560',
        fontVariant: ['tabular-nums'],
    },

    // ── Status Card ──
    statusCard: {
        marginHorizontal: 24,
        backgroundColor: '#16213E',
        borderRadius: 16,
        padding: 20,
        marginBottom: 32,
    },
    statusRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    statusDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        marginRight: 10,
    },
    dotPending: { backgroundColor: '#FF9800' },
    dotActive: { backgroundColor: '#4CAF50' },
    statusText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#FFF',
    },
    statusHint: {
        fontSize: 13,
        color: '#888',
        marginTop: 8,
    },

    // ── Action Buttons ──
    actionRow: {
        paddingHorizontal: 24,
        gap: 12,
    },
    completeBtn: {
        backgroundColor: '#2ECC71',
        borderRadius: 20,
        paddingVertical: 18,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#2ECC71',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 12,
        elevation: 6,
    },
    completeBtnEmoji: {
        fontSize: 20,
        marginRight: 10,
    },
    completeBtnText: {
        fontSize: 16,
        fontWeight: '800',
        color: '#FFF',
    },
    cancelBtn: {
        backgroundColor: 'rgba(231, 76, 60, 0.15)',
        borderRadius: 16,
        paddingVertical: 14,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(231, 76, 60, 0.3)',
    },
    cancelBtnText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#E74C3C',
    },
});

