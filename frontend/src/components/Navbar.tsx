import { clearSession } from '../lib/api'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  FileText,
  LayoutDashboard,
  Compass,
  MessageSquare,
  User,
  LogOut,
  Menu,
  X
} from 'lucide-react'
import BrandMark from './BrandMark'

export default function Navbar() {
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOpenPath, setMenuOpenPath] = useState<string | null>(null)
  const mobileMenuOpen = menuOpenPath === location.pathname

  const token = localStorage.getItem('token')
  const userEmail = localStorage.getItem('email')

  useEffect(() => {
    if (!mobileMenuOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpenPath(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobileMenuOpen])

  const handleLogout = () => {
    clearSession()
    setMenuOpenPath(null)
    navigate('/login')
  }

  const navLinks = token
    ? [
        { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
        { label: 'Résumé', path: '/upload', icon: FileText },
        { label: 'Roles & Skills', path: '/career', icon: Compass },
        { label: 'Advisor', path: '/chat', icon: MessageSquare },
        { label: 'Profile', path: '/profile', icon: User }
      ]
    : [
        { label: 'Overview', path: '/', icon: LayoutDashboard },
        { label: 'Résumé Audit', path: '/login', icon: FileText },
        { label: 'Role Match', path: '/login', icon: Compass },
        { label: 'Advisor', path: '/login', icon: MessageSquare }
      ]

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/'
    if (path === '/career') return location.pathname === '/career' || location.pathname === '/careers'
    if (path === '/upload') return location.pathname === '/upload' || location.pathname.startsWith('/analysis/')
    return location.pathname.startsWith(path)
  }

  return (
    <header className="sticky top-0 z-50 w-full bg-[#FAF9F6] border-b border-[#E6E3DC]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 h-16">
          <div className="shrink-0">
            <BrandMark to={token ? '/dashboard' : '/'} />
          </div>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
            {navLinks.map((link) => {
              const active = isActive(link.path)
              return (
                <Link
                  key={link.label}
                  to={link.path}
                  aria-current={active ? 'page' : undefined}
                  className={`px-3 py-2 rounded-lg text-[13px] font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                    active
                      ? 'bg-[#EEF2FF] text-[#3730A3] border border-[#C7D2FE]'
                      : 'text-[#4B4E57] hover:text-[#14151A] hover:bg-[#F4F2EE] border border-transparent'
                  }`}
                >
                  <link.icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{link.label}</span>
                </Link>
              )
            })}
          </nav>

          <div className="hidden lg:flex items-center gap-2.5 min-w-0 shrink-0">
            {token ? (
              <div className="flex items-center gap-2 min-w-0">
                <Link
                  to="/profile"
                  title={userEmail || 'Account'}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E6E3DC] text-xs text-[#4B4E57] hover:text-[#14151A] hover:border-[#D6D2C9] max-w-[180px] truncate tabular-data transition-colors"
                >
                  {userEmail || 'Account'}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#4B4E57] hover:text-[#991B1B] hover:bg-[#FEF2F2] rounded-lg border border-transparent hover:border-[#FECACA] transition-colors shrink-0"
                  aria-label="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-3.5 py-2 text-xs font-medium text-[#4B4E57] hover:text-[#14151A] rounded-lg hover:bg-[#F4F2EE] transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#4338CA] hover:bg-[#3730A3] rounded-lg transition-colors"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>

          <div className="lg:hidden flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpenPath(mobileMenuOpen ? null : location.pathname)}
              className="p-2 rounded-lg bg-white text-[#14151A] border border-[#D6D2C9] hover:bg-[#F4F2EE] transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {mobileMenuOpen && (
        <div
          id="mobile-nav-drawer"
          className="lg:hidden bg-[#FAF9F6] border-b border-[#E6E3DC] px-4 py-4 space-y-2"
        >
          {token && (
            <div className="px-3 py-2.5 rounded-lg bg-white border border-[#E6E3DC] text-xs text-[#4B4E57] flex items-center justify-between gap-3">
              <span className="truncate font-medium text-[#14151A]">{userEmail || 'Signed in'}</span>
              <button
                type="button"
                onClick={handleLogout}
                className="text-xs font-medium text-[#991B1B] hover:underline flex items-center gap-1 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          )}

          <nav aria-label="Mobile navigation" className="space-y-1">
            {navLinks.map((link) => {
              const active = isActive(link.path)
              return (
                <Link
                  key={link.label}
                  to={link.path}
                  onClick={() => setMenuOpenPath(null)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#EEF2FF] text-[#3730A3] border border-[#C7D2FE]'
                      : 'text-[#4B4E57] hover:text-[#14151A] hover:bg-[#F4F2EE]'
                  }`}
                >
                  <link.icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{link.label}</span>
                </Link>
              )
            })}
          </nav>

          {!token && (
            <div className="pt-2 border-t border-[#E6E3DC] grid grid-cols-2 gap-2.5">
              <Link
                to="/login"
                onClick={() => setMenuOpenPath(null)}
                className="text-center py-2.5 text-xs font-medium text-[#14151A] bg-white rounded-lg border border-[#D6D2C9] hover:bg-[#F4F2EE]"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                onClick={() => setMenuOpenPath(null)}
                className="text-center py-2.5 text-xs font-semibold text-white bg-[#4338CA] hover:bg-[#3730A3] rounded-lg"
              >
                Get Started
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  )
}
