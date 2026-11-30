import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../ui/Icon';
import AccountIcon from '../ui/AccountIcon';
import useLogout from '../../hooks/useLogout';
import './UserProfileDropdown.css';

/* The account button in the signed-in header + its small menu.
   It keeps the header's existing button look (app-header__btn app-header__account)
   and only adds a chevron and the menu.

   Closes on: outside click, Escape, choosing an item, and any navigation
   (the menu remembers which location it was opened on). */
export default function UserProfileDropdown({ user }) {
  const { t } = useTranslation('settings');
  const location = useLocation();
  const navigate = useNavigate();
  const { logOut, pending } = useLogout();

  const [openedAt, setOpenedAt] = useState(null);
  const open = openedAt === location.key;

  const wrapRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const close = (focusButton = false) => {
    setOpenedAt(null);
    if (focusButton) buttonRef.current?.focus();
  };

  // outside click
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!wrapRef.current?.contains(event.target)) setOpenedAt(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [open]);

  // move focus into the menu when it opens
  useEffect(() => {
    if (open) menuRef.current?.querySelector('[role="menuitem"]')?.focus();
  }, [open]);

  const items = () => Array.from(menuRef.current?.querySelectorAll('[role="menuitem"]') ?? []);

  const onMenuKeyDown = (event) => {
    const list = items();
    const index = list.indexOf(document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      list[(index + 1) % list.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      list[(index - 1 + list.length) % list.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      list[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      list[list.length - 1]?.focus();
    } else if (event.key === 'Tab') {
      close();
    }
  };

  const onButtonKeyDown = (event) => {
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !open) {
      event.preventDefault();
      setOpenedAt(location.key);
    }
  };

  const handleLogout = async () => {
    close();
    const result = await logOut();
    // backend not connected (or failed): the session is NOT ended —
    // show the explanation on the Account Management section instead
    if (result !== 'done') {
      navigate('/settings?section=account', { state: { logoutResult: result } });
    }
  };

  return (
    <div className="profile-menu" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`app-header__btn app-header__account profile-menu__button${open ? ' is-open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="profile-menu-list"
        aria-label={t('menu.buttonAria', { name: user.name })}
        onClick={() => setOpenedAt(open ? null : location.key)}
        onKeyDown={onButtonKeyDown}
      >
        
        {user.name}
        <Icon name="chevronDown" size={16} strokeWidth={2.2} className="profile-menu__chevron" />
      </button>

      {open && (
        <div
          id="profile-menu-list"
          ref={menuRef}
          role="menu"
          aria-label={t('menu.aria')}
          className="profile-menu__list"
          onKeyDown={onMenuKeyDown}
        >
          <Link to="/settings" role="menuitem" className="profile-menu__item" onClick={() => close()}>
            <AccountIcon name="settings" size={18} />
            {t('menu.settings')}
          </Link>
          <div role="separator" className="profile-menu__separator" />
          <button
            type="button"
            role="menuitem"
            className="profile-menu__item"
            onClick={handleLogout}
            disabled={pending}
          >
            <AccountIcon name="logOut" size={18} />
            {t('menu.logout')}
          </button>
        </div>
      )}
    </div>
  );
}
