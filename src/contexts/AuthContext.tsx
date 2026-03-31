import React, { createContext, useContext, useEffect, useState } from 'react';
import { AuthService } from '../services/auth';
import { locationWS } from '../services/locationWS';
import { clearPushTokenCache, syncPushToken } from '../services/pushToken';

interface User {
    $id: string;
    email: string;
    name: string;
}

interface AuthContextType {
    user: User | null;
    isLoading: boolean;
    hasProfile: boolean;
    login: (email: string, password: string) => Promise<void>;
    signup: (email: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
    setHasProfile: (value: boolean) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [hasProfile, setHasProfile] = useState(false);

    useEffect(() => {
        checkAuth();
    }, []);

    const checkAuth = async () => {
        try {
            const currentUser = await AuthService.getCurrentUser();
            if (currentUser) {
                setUser(currentUser as User);
                // Check if profile setup is complete
                const profileExists = await AuthService.hasProfile(currentUser.$id);
                setHasProfile(profileExists);
                if (profileExists) {
                    void syncPushToken();
                }
            } else {
                locationWS.disconnect('auth', true);
                clearPushTokenCache();
                setUser(null);
                setHasProfile(false);
            }
        } catch {
            locationWS.disconnect('auth', true);
            clearPushTokenCache();
            setUser(null);
            setHasProfile(false);
        } finally {
            setIsLoading(false);
        }
    };

    const login = async (email: string, password: string) => {
        await AuthService.login(email, password);
        const currentUser = await AuthService.getCurrentUser();
        setUser(currentUser as User);
        if (currentUser) {
            const profileExists = await AuthService.hasProfile(currentUser.$id);
            setHasProfile(profileExists);
            if (profileExists) {
                void syncPushToken();
            }
        }
    };

    const signup = async (email: string, password: string) => {
        await AuthService.signup(email, password);
        const currentUser = await AuthService.getCurrentUser();
        setUser(currentUser as User);
        setHasProfile(false); // New user, no profile yet
        clearPushTokenCache();
    };

    const logout = async () => {
        try {
            await AuthService.apiRequest('/api/me', {
                method: 'PATCH',
                body: JSON.stringify({ fcmToken: '' }),
            });
        } catch { }
        await AuthService.logout();
        locationWS.disconnect('auth', true);
        clearPushTokenCache();
        setUser(null);
        setHasProfile(false);
    };

    return (
        <AuthContext.Provider value={{ user, isLoading, hasProfile, login, signup, logout, setHasProfile }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = (): AuthContextType => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
