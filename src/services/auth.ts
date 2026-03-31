import { API_BASE_URL, supabase } from '../config/supabase';

type AppUser = {
  $id: string;
  email: string;
  name: string;
};

function toAppUser(user: any): AppUser {
  return {
    $id: user.id,
    email: user.email || '',
    name: user.user_metadata?.name || user.user_metadata?.full_name || '',
  };
}

export const AuthService = {
  /**
   * Sign up a new user with Supabase.
   */
  async signup(email: string, password: string): Promise<void> {
    const { error } = await supabase.auth.signUp({
      email,
      password,
    });
    if (error) {
      throw error;
    }

    // Keep existing UX: log in immediately after signup.
    await this.login(email, password);
  },

  /**
   * Log in with email/password via Supabase.
   */
  async login(email: string, password: string): Promise<void> {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      throw error;
    }
  },

  /**
   * Log out and clear the persisted session.
   */
  async logout(): Promise<void> {
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw error;
    }
  },

  /**
   * Get the current user from Supabase, or null if not logged in.
   */
  async getCurrentUser(): Promise<AppUser | null> {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      return null;
    }
    return toAppUser(data.user);
  },

  /**
   * Check if the user has completed profile setup.
   */
  async hasProfile(_userId: string): Promise<boolean> {
    try {
      const res = await this.apiRequest('/api/me');
      return res.ok;
    } catch {
      return false;
    }
  },

  /**
   * Make an authenticated request to the Go backend.
   */
  async apiRequest(path: string, options: RequestInit = {}): Promise<Response> {
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) {
      throw new Error('No active Supabase session');
    }

    return fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        ...options.headers,
      },
    });
  },
};
