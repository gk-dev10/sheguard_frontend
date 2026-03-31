// Agora service wrapper for SOS video/voice streaming.
// NOTE: Agora React Native SDK requires a development build (expo-dev-client).
// This will NOT work in Expo Go. You need to run: npx expo prebuild && npx expo run:android

// For the MVP, we'll create the service interface and implement it when
// using a development build. In Expo Go, SOS will work with location-only mode.

export interface AgoraConfig {
    appId: string;
    channelName: string;
    token: string;
    uid?: number;
}

class AgoraService {
    private isJoined = false;
    private channelName = '';
    private autoLeaveTimer: ReturnType<typeof setTimeout> | null = null;

    /**
     * Join an Agora channel for SOS streaming.
     * In production, this starts camera + microphone and broadcasts to the channel.
     */
    async joinChannel(config: AgoraConfig): Promise<void> {
        console.log('[Agora] Joining channel:', config.channelName);
        this.channelName = config.channelName;
        this.isJoined = true;

        // Auto-leave after 10 minutes to protect free tier
        this.autoLeaveTimer = setTimeout(() => {
            console.log('[Agora] Auto-leaving after 10 min timeout');
            this.leaveChannel();
        }, 10 * 60 * 1000);

        // TODO: When using expo-dev-client, integrate react-native-agora here:
        // import { createAgoraRtcEngine } from 'react-native-agora';
        // const engine = createAgoraRtcEngine();
        // engine.initialize({ appId: config.appId });
        // engine.enableVideo();
        // engine.startPreview();
        // engine.joinChannel(config.token, config.channelName, config.uid || 0, {});
    }

    /**
     * Leave the Agora channel and clean up all resources.
     * CRITICAL: Always call this to avoid leaking Agora minutes.
     */
    async leaveChannel(): Promise<void> {
        if (!this.isJoined) return;

        console.log('[Agora] Leaving channel:', this.channelName);

        // Clear auto-leave timer
        if (this.autoLeaveTimer) {
            clearTimeout(this.autoLeaveTimer);
            this.autoLeaveTimer = null;
        }

        this.isJoined = false;
        this.channelName = '';

        // TODO: When using expo-dev-client:
        // engine.leaveChannel();
        // engine.stopPreview();
        // engine.release();  // IMPORTANT: release engine to free resources
    }

    /**
     * Check if currently in a channel.
     */
    get isInChannel(): boolean {
        return this.isJoined;
    }

    /**
     * Get current channel name.
     */
    get currentChannel(): string {
        return this.channelName;
    }
}

export const agoraService = new AgoraService();
