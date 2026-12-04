import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  FileUp,
  Compass,
  MessageSquare,
  User,
  LogOut,
  Menu,
  X
} from 'lucide-react'
import { clearSession } from '../lib/api'
import BrandMark from './BrandMark'

const NAV_ITEMS = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Upload résumé', path: '/upload', icon: FileUp },
  { label: 'Roles & gaps', path: '/career', icon: Compass },
  { label: 'Advisor', path: '/chat', icon: MessageSquare },
  { label: 'Profile', path: '/profile', icon: User },
]

export default function WorkspaceShell({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOpenPath, setMenuOpenPath] = useState<string | null>(null)
  const mobileMenuOpen = menuOpenPath === location.pathname
  const userEmail = localStorage.getItem('email') || 'Account'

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

  const isActive = (path: string) => {
    if (path === '/career') return location.pathname === '/career' || location.pathname === '/careers'
    if (path === '/upload') return location.pathname === '/upload' || location.pathname.startsWith('/analysis/')
    return location.pathname.startsWith(path)
  }

  const renderLinks = (onSelect?: () => void) => (
    <nav aria-label="Workspace navigation" className="space-y-0.5">
      {NAV_ITEMS.map((item) => {
        const active = isActive(item.path)
        return (
          <Link
            key={item.path}
            to={item.path}
            onClick={onSelect}
            aria-current={active ? 'page' : undefined}
            className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
              active
                ? 'bg-white text-[#111318] border border-[#E4E4E7]'
                : 'text-[#4B5563] hover:text-[#111318] hover:bg-[#EBECEF]/70 border border-transparent'
            }`}
          >
            <item.icon
              className={`w-4 h-4 shrink-0 ${active ? 'text-[#4338CA]' : 'text-[#6B7280]'}`}
              aria-hidden="true"
            />
            <span className="truncate">{item.label}</span>
          </Link>
        )
      })}
    </nav>
  )

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111318] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Workspace sidebar"
        className="hidden lg:flex lg:flex-col lg:w-56 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[#F4F4F5] border-r border-[#E4E4E7]"
      >
        <div className="h-14 px-4 flex items-center border-b border-[#E4E4E7] shrink-0">
          <BrandMark to="/dashboard" />
        </div>

        <div className="flex-1 overflow-y-auto px-2.5 py-3">
          {renderLinks()}
        </div>

        <div className="p-2.5 border-t border-[#E4E4E7] space-y-1 shrink-0">
          <Link
            to="/profile"
            title={userEmail}
            className="block px-2.5 py-1.5 rounded-md text-xs text-[#4B5563] hover:text-[#111318] hover:bg-[#EBECEF]/70 truncate tabular-data"
          >
            {userEmail}
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#4B5563] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Sticky Header */}
      <header className="lg:hidden sticky top-0 z-40 h-14 bg-[#FAFAFA] border-b border-[#E4E4E7] px-4 flex items-center justify-between gap-3 shrink-0">
        <BrandMark to="/dashboard" />
        <button
          type="button"
          onClick={() => setMenuOpenPath(mobileMenuOpen ? null : location.pathname)}
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileMenuOpen}
          aria-controls="workspace-mobile-nav"
          className="p-2 rounded-lg bg-white border border-[#D4D4D8] text-[#111318] hover:bg-[#F4F4F5] min-h-[40px] min-w-[40px] flex items-center justify-center"
        >
          {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        </button>
      </header>

      {mobileMenuOpen && (
        <div
          id="workspace-mobile-nav"
          className="lg:hidden bg-[#F4F4F5] border-b border-[#E4E4E7] px-4 py-3 space-y-3"
        >
          {renderLinks(() => setMenuOpenPath(null))}
          <div className="pt-2.5 border-t border-[#E4E4E7] flex items-center justify-between gap-3 text-xs">
            <Link
              to="/profile"
              onClick={() => setMenuOpenPath(null)}
              className="text-[#4B5563] truncate tabular-data"
            >
              {userEmail}
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 font-medium text-[#B91C1C] shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main id="main-content" className="flex-1 min-w-0">
        {children}
      </main>
    </div>
  )
}
