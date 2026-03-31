import React, { useEffect, useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    TextInput,
    Alert,
    ActivityIndicator,
    Modal,
    RefreshControl,
} from 'react-native';
import * as Contacts from 'expo-contacts';
import { useAuth } from '../../contexts/AuthContext';
import { AuthService } from '../../services/auth';

interface AppContact {
    $id: string;
    contactUserId: string;
    type: 'casual' | 'trusted';
    status: string;
    name?: string;
    phone?: string;
}

interface PhoneContact {
    id: string;
    name: string;
    phones: string[];
}

export default function ContactsScreen() {
    const { user } = useAuth();
    const [contacts, setContacts] = useState<AppContact[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);
    const [searchPhone, setSearchPhone] = useState('');
    const [searchResult, setSearchResult] = useState<{ userId: string; name: string; phone: string } | null>(null);
    const [isSearching, setIsSearching] = useState(false);
    const [isAdding, setIsAdding] = useState(false);

    // Phone contacts state
    const [phoneContacts, setPhoneContacts] = useState<PhoneContact[]>([]);
    const [filteredPhoneContacts, setFilteredPhoneContacts] = useState<PhoneContact[]>([]);
    const [phoneContactSearch, setPhoneContactSearch] = useState('');
    const [showPhoneContacts, setShowPhoneContacts] = useState(false);
    const [isLoadingPhoneContacts, setIsLoadingPhoneContacts] = useState(false);

    useEffect(() => {
        fetchContacts();
    }, []);

    const fetchContacts = async () => {
        if (!user) return;
        try {
            const res = await AuthService.apiRequest('/api/contacts');
            if (!res.ok) {
                throw new Error('Failed to load contacts');
            }
            const payload = await res.json();
            setContacts(payload.contacts || []);
        } catch (error: any) {
            Alert.alert('Error', 'Failed to load contacts');
        } finally {
            setIsLoading(false);
            setRefreshing(false);
        }
    };

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        fetchContacts();
    }, []);

    // ─── Import Phone Contacts ──────────────────────────────────────────
    const handleImportPhoneContacts = async () => {
        setIsLoadingPhoneContacts(true);
        try {
            const { status } = await Contacts.requestPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert('Permission Denied', 'Contacts permission is required to import from your phone');
                setIsLoadingPhoneContacts(false);
                return;
            }

            const { data } = await Contacts.getContactsAsync({
                fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Name],
                sort: Contacts.SortTypes.FirstName,
            });

            // Filter contacts that have at least one phone number
            const withPhones: PhoneContact[] = data
                .filter(c => c.phoneNumbers && c.phoneNumbers.length > 0)
                .map(c => ({
                    id: c.id || Math.random().toString(),
                    name: c.name || c.firstName || 'Unknown',
                    phones: (c.phoneNumbers || []).map(p => p.number || '').filter(Boolean),
                }));

            setPhoneContacts(withPhones);
            setFilteredPhoneContacts(withPhones);
            setShowPhoneContacts(true);
            setPhoneContactSearch('');
        } catch (error: any) {
            Alert.alert('Error', 'Failed to load phone contacts');
        } finally {
            setIsLoadingPhoneContacts(false);
        }
    };

    // Filter phone contacts by search text
    useEffect(() => {
        if (!phoneContactSearch.trim()) {
            setFilteredPhoneContacts(phoneContacts);
            return;
        }
        const q = phoneContactSearch.toLowerCase();
        setFilteredPhoneContacts(
            phoneContacts.filter(c =>
                c.name.toLowerCase().includes(q) ||
                c.phones.some(p => p.includes(q))
            )
        );
    }, [phoneContactSearch, phoneContacts]);

    // When a phone contact is selected, fill phone and search
    const handleSelectPhoneContact = (phone: string) => {
        // Normalize: strip spaces, dashes, parens
        const normalized = phone.replace(/[\s\-\(\)]/g, '');
        setSearchPhone(normalized);
        setShowPhoneContacts(false);
        // Auto-search
        searchByPhone(normalized);
    };

    // ─── Search & Add ───────────────────────────────────────────────────
    const searchByPhone = async (phoneToSearch: string) => {
        const trimmed = phoneToSearch.trim();
        if (!trimmed) return;
        setIsSearching(true);
        setSearchResult(null);

        try {
            const res = await AuthService.apiRequest(`/api/contacts/search?phone=${encodeURIComponent(trimmed)}`);
            if (res.status === 404) {
                Alert.alert('Not Found', 'No user found with this phone number on SheGuard. They need to sign up first!');
                return;
            }
            if (!res.ok) {
                throw new Error('Search failed');
            }

            const doc = await res.json();
            if (doc.userId === user?.$id) {
                Alert.alert('Oops', "You can't add yourself as a contact");
                return;
            }

            const alreadyAdded = contacts.some(c => c.contactUserId === doc.userId);
            if (alreadyAdded) {
                Alert.alert('Already Added', 'This person is already in your contacts');
                return;
            }

            setSearchResult({ userId: doc.userId, name: doc.name, phone: doc.phone });
        } catch {
            Alert.alert('Error', 'Search failed');
        } finally {
            setIsSearching(false);
        }
    };

    const handleSearch = () => searchByPhone(searchPhone);

    const handleAddContact = async (type: 'casual' | 'trusted') => {
        if (!searchResult || !user) return;

        if (type === 'trusted') {
            const trustedCount = contacts.filter(c => c.type === 'trusted').length;
            if (trustedCount >= 5) {
                Alert.alert('Limit Reached', 'You can have a maximum of 5 trusted contacts');
                return;
            }
        }

        setIsAdding(true);
        try {
            const res = await AuthService.apiRequest('/api/contacts', {
                method: 'POST',
                body: JSON.stringify({
                    phone: searchResult.phone,
                    type,
                }),
            });
            if (!res.ok) {
                const errorBody = await res.json().catch(() => ({}));
                throw new Error(errorBody?.error || 'Failed to add contact');
            }

            setShowAddModal(false);
            setSearchPhone('');
            setSearchResult(null);
            fetchContacts();
            Alert.alert('Success', `${searchResult.name} added as ${type} contact`);
        } catch (error: any) {
            Alert.alert('Error', error?.message || 'Failed to add contact');
        } finally {
            setIsAdding(false);
        }
    };

    const handleToggleType = async (contact: AppContact) => {
        const newType = contact.type === 'casual' ? 'trusted' : 'casual';

        if (newType === 'trusted') {
            const trustedCount = contacts.filter(c => c.type === 'trusted').length;
            if (trustedCount >= 5) {
                Alert.alert('Limit Reached', 'Maximum 5 trusted contacts allowed');
                return;
            }
        }

        try {
            const res = await AuthService.apiRequest(`/api/contacts/${contact.$id}`, {
                method: 'PATCH',
                body: JSON.stringify({ type: newType }),
            });
            if (!res.ok) {
                throw new Error('Failed to update contact');
            }
            fetchContacts();
        } catch {
            Alert.alert('Error', 'Failed to update contact');
        }
    };

    const handleDelete = (contact: AppContact) => {
        // Enforce minimum 1 contact
        if (contacts.length <= 1) {
            Alert.alert(
                'Cannot Remove',
                'You must have at least one contact. Add another contact before removing this one.',
                [{ text: 'OK' }]
            );
            return;
        }

        Alert.alert('Remove Contact', `Remove ${contact.name} from your contacts?`, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Remove', style: 'destructive', onPress: async () => {
                    try {
                        const res = await AuthService.apiRequest(`/api/contacts/${contact.$id}`, {
                            method: 'DELETE',
                        });
                        if (!res.ok) {
                            throw new Error('Failed to remove contact');
                        }
                        fetchContacts();
                    } catch {
                        Alert.alert('Error', 'Failed to remove contact');
                    }
                }
            },
        ]);
    };

    const trustedCount = contacts.filter(c => c.type === 'trusted').length;
    const casualCount = contacts.filter(c => c.type === 'casual').length;
    const isLastContact = contacts.length <= 1;

    const renderContact = ({ item }: { item: AppContact }) => (
        <View style={styles.contactCard}>
            <View style={styles.contactAvatar}>
                <Text style={styles.contactAvatarText}>{item.name?.charAt(0)?.toUpperCase() || '?'}</Text>
            </View>
            <View style={styles.contactInfo}>
                <Text style={styles.contactName}>{item.name}</Text>
                <Text style={styles.contactPhone}>{item.phone}</Text>
            </View>
            <TouchableOpacity
                style={[styles.typeBadge, item.type === 'trusted' ? styles.trustedBadge : styles.casualBadge]}
                onPress={() => handleToggleType(item)}
            >
                <Text style={[styles.typeBadgeText, item.type === 'trusted' && styles.trustedBadgeText]}>
                    {item.type === 'trusted' ? '⭐ Trusted' : 'Casual'}
                </Text>
            </TouchableOpacity>
            <TouchableOpacity
                style={[styles.deleteBtn, isLastContact && styles.deleteBtnDisabled]}
                onPress={() => handleDelete(item)}
            >
                <Text style={[styles.deleteBtnText, isLastContact && styles.deleteBtnTextDisabled]}>✕</Text>
            </TouchableOpacity>
        </View>
    );

    const renderPhoneContact = ({ item }: { item: PhoneContact }) => (
        <View style={styles.phoneContactCard}>
            <View style={styles.phoneContactAvatar}>
                <Text style={styles.phoneContactAvatarText}>{item.name.charAt(0).toUpperCase()}</Text>
            </View>
            <View style={styles.phoneContactInfo}>
                <Text style={styles.phoneContactName}>{item.name}</Text>
                {item.phones.map((phone, idx) => (
                    <TouchableOpacity
                        key={idx}
                        style={styles.phoneRow}
                        onPress={() => handleSelectPhoneContact(phone)}
                    >
                        <Text style={styles.phoneContactNumber}>{phone}</Text>
                        <Text style={styles.phoneSelectBtn}>+ Add</Text>
                    </TouchableOpacity>
                ))}
            </View>
        </View>
    );

    if (isLoading) {
        return <View style={styles.loading}><ActivityIndicator size="large" color="#E94560" /></View>;
    }

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <Text style={styles.title}>Contacts</Text>
                <Text style={styles.subtitle}>
                    {trustedCount}/5 trusted · {casualCount} casual
                </Text>
            </View>

            {/* Contact List */}
            <FlatList
                data={contacts}
                keyExtractor={(item) => item.$id}
                renderItem={renderContact}
                contentContainerStyle={styles.list}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#E94560" />}
                ListEmptyComponent={
                    <View style={styles.emptyState}>
                        <Text style={styles.emptyIcon}>👥</Text>
                        <Text style={styles.emptyTitle}>No contacts yet</Text>
                        <Text style={styles.emptySubtitle}>Add people who also use SheGuard</Text>
                    </View>
                }
            />

            {/* Minimum contact hint */}
            {isLastContact && contacts.length === 1 && (
                <View style={styles.minContactHint}>
                    <Text style={styles.minContactHintText}>⚠️ At least 1 contact is required</Text>
                </View>
            )}

            {/* FAB — Add Contact */}
            <TouchableOpacity
                style={styles.fab}
                onPress={() => { setShowAddModal(true); setSearchPhone(''); setSearchResult(null); setShowPhoneContacts(false); }}
                activeOpacity={0.8}
            >
                <Text style={styles.fabText}>+</Text>
            </TouchableOpacity>

            {/* Add Contact Modal */}
            <Modal visible={showAddModal} transparent animationType="slide" onRequestClose={() => setShowAddModal(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Add Contact</Text>
                        <Text style={styles.modalSubtitle}>
                            {showPhoneContacts ? 'Select a contact from your phone' : 'Import from phone or search manually'}
                        </Text>

                        {!showPhoneContacts ? (
                            <>
                                {/* Import from Phone Button */}
                                <TouchableOpacity
                                    style={styles.importPhoneBtn}
                                    onPress={handleImportPhoneContacts}
                                    disabled={isLoadingPhoneContacts}
                                    activeOpacity={0.8}
                                >
                                    {isLoadingPhoneContacts ? (
                                        <ActivityIndicator color="#FFF" size="small" />
                                    ) : (
                                        <>
                                            <Text style={styles.importPhoneIcon}>📱</Text>
                                            <Text style={styles.importPhoneText}>Import from Phone Contacts</Text>
                                        </>
                                    )}
                                </TouchableOpacity>

                                {/* Divider */}
                                <View style={styles.dividerRow}>
                                    <View style={styles.dividerLine} />
                                    <Text style={styles.dividerText}>or search manually</Text>
                                    <View style={styles.dividerLine} />
                                </View>

                                {/* Manual Search */}
                                <View style={styles.searchRow}>
                                    <TextInput
                                        style={styles.searchInput}
                                        placeholder="Phone number"
                                        placeholderTextColor="#555"
                                        keyboardType="phone-pad"
                                        value={searchPhone}
                                        onChangeText={setSearchPhone}
                                    />
                                    <TouchableOpacity
                                        style={[styles.searchBtn, isSearching && styles.buttonDisabled]}
                                        onPress={handleSearch}
                                        disabled={isSearching}
                                    >
                                        {isSearching
                                            ? <ActivityIndicator color="#FFF" size="small" />
                                            : <Text style={styles.searchBtnText}>🔍</Text>
                                        }
                                    </TouchableOpacity>
                                </View>

                                {/* Search Result */}
                                {searchResult && (
                                    <View style={styles.resultCard}>
                                        <View style={styles.resultAvatar}>
                                            <Text style={styles.resultAvatarText}>{searchResult.name.charAt(0).toUpperCase()}</Text>
                                        </View>
                                        <View style={styles.resultInfo}>
                                            <Text style={styles.resultName}>{searchResult.name}</Text>
                                            <Text style={styles.resultPhone}>{searchResult.phone}</Text>
                                        </View>
                                        <View style={styles.resultActions}>
                                            <TouchableOpacity
                                                style={styles.addCasualBtn}
                                                onPress={() => handleAddContact('casual')}
                                                disabled={isAdding}
                                            >
                                                <Text style={styles.addBtnText}>Casual</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[styles.addTrustedBtn, trustedCount >= 5 && styles.buttonDisabled]}
                                                onPress={() => handleAddContact('trusted')}
                                                disabled={isAdding || trustedCount >= 5}
                                            >
                                                <Text style={styles.addBtnText}>⭐ Trusted</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                )}
                            </>
                        ) : (
                            <>
                                {/* Phone Contacts List */}
                                <View style={styles.phoneSearchRow}>
                                    <TextInput
                                        style={styles.phoneSearchInput}
                                        placeholder="Search contacts..."
                                        placeholderTextColor="#555"
                                        value={phoneContactSearch}
                                        onChangeText={setPhoneContactSearch}
                                    />
                                    <TouchableOpacity
                                        style={styles.phoneBackBtn}
                                        onPress={() => setShowPhoneContacts(false)}
                                    >
                                        <Text style={styles.phoneBackBtnText}>← Back</Text>
                                    </TouchableOpacity>
                                </View>

                                <FlatList
                                    data={filteredPhoneContacts}
                                    keyExtractor={(item) => item.id}
                                    renderItem={renderPhoneContact}
                                    style={styles.phoneContactList}
                                    ListEmptyComponent={
                                        <View style={styles.phoneEmptyState}>
                                            <Text style={styles.phoneEmptyText}>No contacts found</Text>
                                        </View>
                                    }
                                />

                                {/* Searching indicator after selecting phone contact */}
                                {isSearching && (
                                    <View style={styles.searchingOverlay}>
                                        <ActivityIndicator color="#E94560" size="large" />
                                        <Text style={styles.searchingText}>Searching SheGuard users...</Text>
                                    </View>
                                )}

                                {/* Search result shows here too */}
                                {searchResult && (
                                    <View style={styles.resultCard}>
                                        <View style={styles.resultAvatar}>
                                            <Text style={styles.resultAvatarText}>{searchResult.name.charAt(0).toUpperCase()}</Text>
                                        </View>
                                        <View style={styles.resultInfo}>
                                            <Text style={styles.resultName}>{searchResult.name}</Text>
                                            <Text style={styles.resultPhone}>{searchResult.phone}</Text>
                                        </View>
                                        <View style={styles.resultActions}>
                                            <TouchableOpacity
                                                style={styles.addCasualBtn}
                                                onPress={() => handleAddContact('casual')}
                                                disabled={isAdding}
                                            >
                                                <Text style={styles.addBtnText}>Casual</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[styles.addTrustedBtn, trustedCount >= 5 && styles.buttonDisabled]}
                                                onPress={() => handleAddContact('trusted')}
                                                disabled={isAdding || trustedCount >= 5}
                                            >
                                                <Text style={styles.addBtnText}>⭐ Trusted</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                )}
                            </>
                        )}

                        <TouchableOpacity style={styles.closeBtn} onPress={() => setShowAddModal(false)}>
                            <Text style={styles.closeBtnText}>Close</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0D0D1A' },
    loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0D0D1A' },
    header: { paddingTop: 60, paddingHorizontal: 24, paddingBottom: 16 },
    title: { fontSize: 28, fontWeight: '800', color: '#FFF' },
    subtitle: { fontSize: 13, color: '#888', marginTop: 4 },
    list: { paddingHorizontal: 16, paddingBottom: 100 },

    // Contact Card
    contactCard: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: '#1A1A2E', borderRadius: 14,
        padding: 14, marginBottom: 10,
        borderWidth: 1, borderColor: '#2A2A3E',
    },
    contactAvatar: {
        width: 44, height: 44, borderRadius: 22,
        backgroundColor: '#2A2A3E', justifyContent: 'center', alignItems: 'center',
    },
    contactAvatarText: { fontSize: 18, fontWeight: '700', color: '#E94560' },
    contactInfo: { flex: 1, marginLeft: 12 },
    contactName: { fontSize: 16, fontWeight: '600', color: '#FFF' },
    contactPhone: { fontSize: 12, color: '#888', marginTop: 2 },
    typeBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
    casualBadge: { backgroundColor: '#2A2A3E' },
    trustedBadge: { backgroundColor: 'rgba(233, 69, 96, 0.2)' },
    typeBadgeText: { fontSize: 11, fontWeight: '700', color: '#888' },
    trustedBadgeText: { color: '#E94560' },
    deleteBtn: { marginLeft: 8, padding: 6 },
    deleteBtnDisabled: { opacity: 0.3 },
    deleteBtnText: { color: '#555', fontSize: 16 },
    deleteBtnTextDisabled: { color: '#333' },

    // Minimum contact hint
    minContactHint: {
        position: 'absolute', bottom: 90, left: 16, right: 16,
        backgroundColor: 'rgba(233, 69, 96, 0.15)', borderRadius: 12,
        paddingVertical: 10, paddingHorizontal: 16,
        borderWidth: 1, borderColor: 'rgba(233, 69, 96, 0.3)',
    },
    minContactHintText: { color: '#E94560', fontSize: 12, fontWeight: '600', textAlign: 'center' },

    // Empty State
    emptyState: { alignItems: 'center', marginTop: 80 },
    emptyIcon: { fontSize: 48, marginBottom: 12 },
    emptyTitle: { fontSize: 18, fontWeight: '700', color: '#FFF' },
    emptySubtitle: { fontSize: 14, color: '#888', marginTop: 4 },

    // FAB
    fab: {
        position: 'absolute', bottom: 24, right: 24,
        width: 56, height: 56, borderRadius: 28,
        backgroundColor: '#E94560', justifyContent: 'center', alignItems: 'center',
        shadowColor: '#E94560', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 12, elevation: 8,
    },
    fabText: { fontSize: 28, color: '#FFF', fontWeight: '300', marginTop: -2 },

    // Modal
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
    modalContent: { backgroundColor: '#16213E', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 28, paddingBottom: 40, maxHeight: '85%' },
    modalTitle: { fontSize: 22, fontWeight: '800', color: '#FFF', marginBottom: 4 },
    modalSubtitle: { fontSize: 14, color: '#888', marginBottom: 20 },

    // Import from Phone Button
    importPhoneBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        backgroundColor: '#2A2A3E', borderRadius: 14,
        paddingVertical: 16, paddingHorizontal: 20,
        marginBottom: 16,
        borderWidth: 1.5, borderColor: '#3A3A4E',
    },
    importPhoneIcon: { fontSize: 22, marginRight: 10 },
    importPhoneText: { fontSize: 16, fontWeight: '700', color: '#FFF' },

    // Divider
    dividerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    dividerLine: { flex: 1, height: 1, backgroundColor: '#2A2A3E' },
    dividerText: { color: '#555', fontSize: 12, marginHorizontal: 12 },

    // Search
    searchRow: { flexDirection: 'row', marginBottom: 16 },
    searchInput: { flex: 1, backgroundColor: '#0D0D1A', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#FFF', borderWidth: 1.5, borderColor: '#2A2A3E' },
    searchBtn: { marginLeft: 10, backgroundColor: '#E94560', borderRadius: 12, width: 50, justifyContent: 'center', alignItems: 'center' },
    searchBtnText: { fontSize: 20 },
    buttonDisabled: { opacity: 0.5 },

    // Search Result
    resultCard: { backgroundColor: '#0D0D1A', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#2A2A3E', marginBottom: 16 },
    resultAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#E94560', justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
    resultAvatarText: { fontSize: 20, fontWeight: '700', color: '#FFF' },
    resultInfo: { marginBottom: 12 },
    resultName: { fontSize: 18, fontWeight: '700', color: '#FFF' },
    resultPhone: { fontSize: 13, color: '#888', marginTop: 2 },
    resultActions: { flexDirection: 'row', gap: 10 },
    addCasualBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: '#2A2A3E', alignItems: 'center' },
    addTrustedBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: '#E94560', alignItems: 'center' },
    addBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },

    // Phone Contacts
    phoneSearchRow: { flexDirection: 'row', marginBottom: 12, alignItems: 'center' },
    phoneSearchInput: {
        flex: 1, backgroundColor: '#0D0D1A', borderRadius: 12,
        paddingHorizontal: 16, paddingVertical: 12, fontSize: 15, color: '#FFF',
        borderWidth: 1.5, borderColor: '#2A2A3E',
    },
    phoneBackBtn: { marginLeft: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#2A2A3E' },
    phoneBackBtnText: { color: '#FFF', fontSize: 13, fontWeight: '600' },
    phoneContactList: { maxHeight: 300, marginBottom: 12 },
    phoneContactCard: {
        flexDirection: 'row', alignItems: 'flex-start',
        backgroundColor: '#0D0D1A', borderRadius: 12,
        padding: 12, marginBottom: 8,
        borderWidth: 1, borderColor: '#2A2A3E',
    },
    phoneContactAvatar: {
        width: 40, height: 40, borderRadius: 20,
        backgroundColor: '#2A2A3E', justifyContent: 'center', alignItems: 'center',
        marginRight: 12, marginTop: 2,
    },
    phoneContactAvatarText: { fontSize: 16, fontWeight: '700', color: '#E94560' },
    phoneContactInfo: { flex: 1 },
    phoneContactName: { fontSize: 15, fontWeight: '600', color: '#FFF', marginBottom: 4 },
    phoneRow: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingVertical: 4,
    },
    phoneContactNumber: { fontSize: 13, color: '#888' },
    phoneSelectBtn: { fontSize: 12, fontWeight: '700', color: '#E94560', paddingHorizontal: 8, paddingVertical: 4, backgroundColor: 'rgba(233,69,96,0.15)', borderRadius: 8 },
    phoneEmptyState: { alignItems: 'center', paddingVertical: 30 },
    phoneEmptyText: { color: '#555', fontSize: 14 },

    // Searching overlay
    searchingOverlay: { alignItems: 'center', paddingVertical: 16 },
    searchingText: { color: '#888', fontSize: 13, marginTop: 8 },

    // Close
    closeBtn: { paddingVertical: 14, alignItems: 'center', borderRadius: 12, borderWidth: 1.5, borderColor: '#2A2A3E' },
    closeBtnText: { color: '#888', fontSize: 15, fontWeight: '600' },
});
