import { FormEvent, useState } from 'react';
import { useLocation, useNavigate, type Location } from 'react-router-dom';

import { useAuthStore } from '../store/authStore';

export const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: Location })?.from?.pathname ?? '/';
  const { login, loading, error } = useAuthStore((state) => ({
    login: state.login,
    loading: state.loading,
    error: state.error,
  }));
  const [email, setEmail] = useState('admin@gok.demo');
  const [password, setPassword] = useState('admin123');
  const [formError, setFormError] = useState<string | undefined>();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await login({ email, password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setFormError('Не удалось войти. Попробуйте снова.');
      console.error(err);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1>Волковский ГОК</h1>
        <p className="login-subtitle">Вход в панель управления статусом работ</p>
        <form className="login-form" onSubmit={handleSubmit}>
          <label>
            <span>Электронная почта</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label>
            <span>Пароль</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          {(formError || error) && <div className="login-error">{formError || error}</div>}
          <button type="submit" disabled={loading}>
            {loading ? 'Загрузка…' : 'Войти'}
          </button>
        </form>
        <div className="login-hints">
          <p className="login-hints__title">Демо учетные записи:</p>
          <div className="login-hints__list">
            <div className="login-hint-item">
              <strong>Администратор:</strong>
              <code>admin@gok.demo / admin123</code>
            </div>
            <div className="login-hint-item">
              <strong>Руководитель проекта:</strong>
              <code>supervisor@gok.demo / supervisor123</code>
            </div>
            <div className="login-hint-item">
              <strong>Оператор:</strong>
              <code>operator@gok.demo / operator123</code>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

