import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { signOut } from '../../services/auth';
import { disablePush } from '../../services/push';

export function LogoutButton({ className = 'profile-edit', onClick }) {
  const navigate = useNavigate();
  const logout = async () => {
    onClick?.();
    try {
      try { await disablePush(); } catch { toast.error('Device notification cleanup could not be confirmed.'); }
      await signOut();
      navigate('/', { replace: true });
    } catch (error) {
      toast.error(error.message);
    }
  };
  return <button type="button" onClick={logout} className={className}>Log out</button>;
}
