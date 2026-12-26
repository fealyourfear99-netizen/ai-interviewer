import { ArrowUpRight, Moon, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Brand } from '@/components/layout/Brand';
import { useTheme } from '@/hooks/useTheme';

export function AccessHeader({ candidate = false }: { candidate?: boolean }) {
  const { isDark, toggleTheme } = useTheme();
  return (
    <header className="fh-access-header">
      <Link to="/" aria-label="FlexHire home">
        <Brand />
      </Link>
      <Link
        className="fh-switch-access"
        to={candidate ? '/signin?role=recruiter' : '/portal/profile'}
      >
        {candidate ? 'Recruiter sign in' : 'I’m a candidate'}
        <ArrowUpRight size={16} />
      </Link>
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {isDark ? <Sun size={17} /> : <Moon size={17} />}
      </button>
    </header>
  );
}
