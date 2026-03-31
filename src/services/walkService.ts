import { AuthService } from './auth';

async function throwIfNotOK(res: Response, fallback: string): Promise<void> {
    if (res.ok) return;
    const body = await res.json().catch(() => ({}));
    const message = typeof body?.error === 'string' && body.error.trim() ? body.error : fallback;
    throw new Error(message);
}

export const WalkService = {
    /**
     * Invite contacts to walk with you.
     */
    async inviteWalk(contactIds: string[]): Promise<any> {
        const res = await AuthService.apiRequest('/api/walk/invite', {
            method: 'POST',
            body: JSON.stringify({ contactIds }),
        });
        await throwIfNotOK(res, 'Failed to invite contacts');
        return res.json();
    },

    /**
     * Accept a walk invitation.
     */
    async acceptWalk(walkId: string): Promise<any> {
        const res = await AuthService.apiRequest(`/api/walk/accept/${walkId}`, {
            method: 'POST',
        });
        await throwIfNotOK(res, 'Failed to accept walk');
        return res.json();
    },

    /**
     * Reject a walk invitation.
     */
    async rejectWalk(walkId: string): Promise<any> {
        const res = await AuthService.apiRequest(`/api/walk/reject/${walkId}`, {
            method: 'POST',
        });
        await throwIfNotOK(res, 'Failed to reject walk');
        return res.json();
    },

    /**
     * Mark walk as completed (arrived safely).
     */
    async completeWalk(walkId: string): Promise<any> {
        const res = await AuthService.apiRequest(`/api/walk/complete/${walkId}`, {
            method: 'POST',
        });
        await throwIfNotOK(res, 'Failed to complete walk');
        return res.json();
    },

    /**
     * Cancel a walk session.
     */
    async cancelWalk(walkId: string): Promise<any> {
        const res = await AuthService.apiRequest(`/api/walk/cancel/${walkId}`, {
            method: 'POST',
        });
        await throwIfNotOK(res, 'Failed to cancel walk');
        return res.json();
    },

    /**
     * Get the user's currently active walk session (if any).
     */
    async getActiveWalk(): Promise<any> {
        const res = await AuthService.apiRequest('/api/walk/active');
        await throwIfNotOK(res, 'Failed to get active walk');
        return res.json();
    },
};
