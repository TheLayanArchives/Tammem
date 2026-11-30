import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { logout, isNotConnected } from '../services/authService';

/* Shared by the profile menu and Account Settings, so the logout
   logic lives in one place (authService.logout).

   Only when the backend confirms the logout does the app leave for
   /login. Until then nothing pretends the session has ended:
   the caller receives 'not_connected' or 'failed' and shows a message. */
export default function useLogout() {
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);

  async function logOut() {
    setPending(true);
    try {
      await logout();
      navigate('/login', { replace: true });
      return 'done';
    } catch (error) {
      return isNotConnected(error) ? 'not_connected' : 'failed';
    } finally {
      setPending(false);
    }
  }

  return { logOut, pending };
}
