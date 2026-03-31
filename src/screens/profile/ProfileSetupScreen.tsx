import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    ActivityIndicator,
    Modal,
} from 'react-native';
import { useAuth } from '../../contexts/AuthContext';
import { AuthService } from '../../services/auth';
import { syncPushToken } from '../../services/pushToken';

export default function ProfileSetupScreen() {
    const { user, setHasProfile } = useAuth();

    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [bloodGroup, setBloodGroup] = useState('');
    const [allergies, setAllergies] = useState('');
    const [medications, setMedications] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [errors, setErrors] = useState<{ name?: string; phone?: string; pin?: string }>({});

    // PIN modal state
    const [showPinModal, setShowPinModal] = useState(false);
    const [pin, setPin] = useState('');
    const [confirmPin, setConfirmPin] = useState('');
    const [pinStep, setPinStep] = useState<'create' | 'confirm'>('create');

    const validate = (): boolean => {
        const newErrors: typeof errors = {};
        if (!name.trim()) newErrors.name = 'Name is required';
        if (!phone.trim()) newErrors.phone = 'Phone number is required';
        else if (phone.replace(/\D/g, '').length < 10) newErrors.phone = 'Enter a valid phone number';
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleContinue = () => {
        if (!validate()) return;
        // Show PIN modal
        setShowPinModal(true);
        setPinStep('create');
        setPin('');
        setConfirmPin('');
    };

    const handlePinSubmit = () => {
        if (pinStep === 'create') {
            if (pin.length !== 4) {
                Alert.alert('Invalid PIN', 'PIN must be exactly 4 digits');
                return;
            }
            setPinStep('confirm');
            setConfirmPin('');
            return;
        }

        // Confirm step
        if (confirmPin !== pin) {
            Alert.alert('PIN Mismatch', 'PINs do not match. Please try again.');
            setPinStep('create');
            setPin('');
            setConfirmPin('');
            return;
        }

        // PIN confirmed — save profile
        setShowPinModal(false);
        saveProfile();
    };

    const saveProfile = async () => {
        if (!user) return;
        setIsLoading(true);
        try {
            const response = await AuthService.apiRequest('/api/me', {
                method: 'PATCH',
                body: JSON.stringify({
                    name: name.trim(),
                    phone: phone.trim(),
                    bloodGroup: bloodGroup.trim(),
                    allergies: allergies.trim(),
                    medications: medications.trim(),
                    pinHash: pin,
                }),
            });
            if (!response.ok) {
                const errorBody = await response.json().catch(() => ({}));
                throw new Error(errorBody?.error || 'Failed to save profile');
            }
            await syncPushToken();
            setHasProfile(true);
            // Navigation will auto-switch to MainTabs via AuthContext
        } catch (error: any) {
            Alert.alert('Error', error?.message || 'Failed to save profile');
        } finally {
            setIsLoading(false);
        }
    };

    const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
            >
                {/* Header */}
                <View style={styles.header}>
                    <Text style={styles.emoji}>👤</Text>
                    <Text style={styles.title}>Set Up Your Profile</Text>
                    <Text style={styles.subtitle}>This helps your contacts identify you</Text>
                </View>

                {/* Form */}
                <View style={styles.form}>
                    {/* Name */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Full Name *</Text>
                        <TextInput
                            style={[styles.input, errors.name && styles.inputError]}
                            placeholder="Enter your name"
                            placeholderTextColor="#555"
                            value={name}
                            onChangeText={(t) => { setName(t); if (errors.name) setErrors(e => ({ ...e, name: undefined })); }}
                            editable={!isLoading}
                        />
                        {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}
                    </View>

                    {/* Phone */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Phone Number *</Text>
                        <TextInput
                            style={[styles.input, errors.phone && styles.inputError]}
                            placeholder="+91 9876543210"
                            placeholderTextColor="#555"
                            keyboardType="phone-pad"
                            value={phone}
                            onChangeText={(t) => { setPhone(t); if (errors.phone) setErrors(e => ({ ...e, phone: undefined })); }}
                            editable={!isLoading}
                        />
                        {errors.phone && <Text style={styles.errorText}>{errors.phone}</Text>}
                    </View>

                    {/* Blood Group */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Blood Group</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                            {bloodGroups.map((bg) => (
                                <TouchableOpacity
                                    key={bg}
                                    style={[styles.chip, bloodGroup === bg && styles.chipSelected]}
                                    onPress={() => setBloodGroup(bloodGroup === bg ? '' : bg)}
                                    disabled={isLoading}
                                >
                                    <Text style={[styles.chipText, bloodGroup === bg && styles.chipTextSelected]}>{bg}</Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    </View>

                    {/* Allergies */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Allergies</Text>
                        <TextInput
                            style={[styles.input, styles.textArea]}
                            placeholder="e.g., Peanuts, Penicillin"
                            placeholderTextColor="#555"
                            multiline
                            numberOfLines={2}
                            value={allergies}
                            onChangeText={setAllergies}
                            editable={!isLoading}
                        />
                    </View>

                    {/* Medications */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Current Medications</Text>
                        <TextInput
                            style={[styles.input, styles.textArea]}
                            placeholder="e.g., Insulin, Aspirin"
                            placeholderTextColor="#555"
                            multiline
                            numberOfLines={2}
                            value={medications}
                            onChangeText={setMedications}
                            editable={!isLoading}
                        />
                    </View>

                    {/* Continue Button */}
                    <TouchableOpacity
                        style={[styles.button, isLoading && styles.buttonDisabled]}
                        onPress={handleContinue}
                        disabled={isLoading}
                        activeOpacity={0.8}
                    >
                        {isLoading ? (
                            <ActivityIndicator color="#FFF" />
                        ) : (
                            <Text style={styles.buttonText}>Continue & Set PIN</Text>
                        )}
                    </TouchableOpacity>
                </View>
            </ScrollView>

            {/* PIN Modal */}
            <Modal
                visible={showPinModal}
                transparent
                animationType="slide"
                onRequestClose={() => setShowPinModal(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>
                            {pinStep === 'create' ? '🔐 Create PIN' : '🔐 Confirm PIN'}
                        </Text>
                        <Text style={styles.modalSubtitle}>
                            {pinStep === 'create'
                                ? 'Create a 4-digit security PIN'
                                : 'Re-enter your PIN to confirm'}
                        </Text>

                        <TextInput
                            style={styles.pinInput}
                            keyboardType="numeric"
                            maxLength={4}
                            secureTextEntry
                            value={pinStep === 'create' ? pin : confirmPin}
                            onChangeText={pinStep === 'create' ? setPin : setConfirmPin}
                            placeholder="● ● ● ●"
                            placeholderTextColor="#555"
                            autoFocus
                        />

                        {/* PIN dots indicator */}
                        <View style={styles.pinDots}>
                            {[0, 1, 2, 3].map((i) => {
                                const currentPin = pinStep === 'create' ? pin : confirmPin;
                                return (
                                    <View
                                        key={i}
                                        style={[styles.dot, i < currentPin.length && styles.dotFilled]}
                                    />
                                );
                            })}
                        </View>

                        <View style={styles.modalButtons}>
                            <TouchableOpacity
                                style={styles.modalCancel}
                                onPress={() => { setShowPinModal(false); setPin(''); setConfirmPin(''); setPinStep('create'); }}
                            >
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalConfirm, (pinStep === 'create' ? pin : confirmPin).length !== 4 && styles.buttonDisabled]}
                                onPress={handlePinSubmit}
                                disabled={(pinStep === 'create' ? pin : confirmPin).length !== 4}
                            >
                                <Text style={styles.modalConfirmText}>
                                    {pinStep === 'create' ? 'Next' : 'Confirm'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0D0D1A' },
    scrollContent: { flexGrow: 1, paddingHorizontal: 28, paddingVertical: 40 },
    header: { alignItems: 'center', marginBottom: 32 },
    emoji: { fontSize: 44, marginBottom: 8 },
    title: { fontSize: 26, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.5 },
    subtitle: { fontSize: 14, color: '#888', marginTop: 4 },
    form: { width: '100%' },
    inputGroup: { marginBottom: 18 },
    label: { fontSize: 13, fontWeight: '600', color: '#AAA', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
    input: { backgroundColor: '#1A1A2E', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#FFFFFF', borderWidth: 1.5, borderColor: '#2A2A3E' },
    inputError: { borderColor: '#E94560' },
    textArea: { minHeight: 60, textAlignVertical: 'top' },
    errorText: { color: '#E94560', fontSize: 12, marginTop: 4, marginLeft: 4 },
    chipScroll: { flexDirection: 'row' },
    chip: { backgroundColor: '#1A1A2E', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, marginRight: 8, borderWidth: 1.5, borderColor: '#2A2A3E' },
    chipSelected: { backgroundColor: '#E94560', borderColor: '#E94560' },
    chipText: { color: '#AAA', fontSize: 14, fontWeight: '600' },
    chipTextSelected: { color: '#FFF' },
    button: { backgroundColor: '#E94560', borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginTop: 12, shadowColor: '#E94560', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 6 },
    buttonDisabled: { opacity: 0.5 },
    buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },

    // PIN Modal
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center' },
    modalContent: { backgroundColor: '#16213E', borderRadius: 20, padding: 32, width: '85%', alignItems: 'center' },
    modalTitle: { fontSize: 22, fontWeight: '800', color: '#FFF', marginBottom: 6 },
    modalSubtitle: { fontSize: 14, color: '#888', marginBottom: 24, textAlign: 'center' },
    pinInput: { backgroundColor: '#0D0D1A', borderRadius: 12, paddingHorizontal: 20, paddingVertical: 16, fontSize: 28, color: '#FFF', textAlign: 'center', width: '80%', letterSpacing: 16, borderWidth: 1.5, borderColor: '#2A2A3E' },
    pinDots: { flexDirection: 'row', marginTop: 16, marginBottom: 24 },
    dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#2A2A3E', marginHorizontal: 6 },
    dotFilled: { backgroundColor: '#E94560' },
    modalButtons: { flexDirection: 'row', width: '100%', justifyContent: 'space-between' },
    modalCancel: { flex: 1, paddingVertical: 14, alignItems: 'center', marginRight: 8, borderRadius: 12, borderWidth: 1.5, borderColor: '#2A2A3E' },
    modalCancelText: { color: '#888', fontSize: 15, fontWeight: '600' },
    modalConfirm: { flex: 1, paddingVertical: 14, alignItems: 'center', marginLeft: 8, borderRadius: 12, backgroundColor: '#E94560' },
    modalConfirmText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});
