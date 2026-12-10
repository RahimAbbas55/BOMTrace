import { useAuth } from '../auth/AuthContext';

export default function HomePage() {
  const { user } = useAuth();

  return (
    <section>
      <h1>Welcome</h1>
      <p>You are signed in as {user.email}.</p>
    </section>
  );
}