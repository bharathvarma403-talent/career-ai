import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import BrandMark from './BrandMark'

export default function Navbar() {
  const location = useLocation()
  const [menuOpenPath, setMenuOpenPath] = useState<string | null>(null)
  const mobileMenuOpen = menuOpenPath === location.pathname
  const token = localStorage.getItem('token')

  useEffect(() => {
    if (!mobileMenuOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpenPath(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobileMenuOpen])

  return (
    <header className="sticky top-0 z-40 w-full bg-[#FAFAFA]/95 backdrop-blur-xs border-b border-[#E4E4E7]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <BrandMark to={token ? '/dashboard' : '/'} />

        <nav aria-label="Primary navigation" className="hidden sm:flex items-center gap-2">
          {token ? (
            <Link
              to="/dashboard"
              className="px-3.5 py-1.5 text-[13px] font-medium text-white bg-[#4338CA] hover:bg-[#3730A3] rounded-lg transition-colors"
            >
              Open dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="px-3 py-1.5 text-[13px] font-medium text-[#4B5563] hover:text-[#111318] rounded-lg hover:bg-[#F4F4F5] transition-colors"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="px-3.5 py-1.5 text-[13px] font-medium text-white bg-[#4338CA] hover:bg-[#3730A3] rounded-lg transition-colors"
              >
                Get started
              </Link>
            </>
          )}
        </nav>

        <button
          type="button"
          onClick={() => setMenuOpenPath(mobileMenuOpen ? null : location.pathname)}
          aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileMenuOpen}
          className="sm:hidden p-2 rounded-lg bg-white border border-[#D4D4D8] text-[#111318] min-h-[38px] min-w-[38px] flex items-center justify-center"
        >
          {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="sm:hidden bg-[#FAFAFA] border-b border-[#E4E4E7] px-4 py-3 grid grid-cols-2 gap-2.5">
          {token ? (
            <Link
              to="/dashboard"
              onClick={() => setMenuOpenPath(null)}
              className="col-span-2 text-center py-2 text-[13px] font-medium text-white bg-[#4338CA] rounded-lg"
            >
              Open dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                onClick={() => setMenuOpenPath(null)}
                className="text-center py-2 text-[13px] font-medium text-[#111318] bg-white border border-[#D4D4D8] rounded-lg"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                onClick={() => setMenuOpenPath(null)}
                className="text-center py-2 text-[13px] font-medium text-white bg-[#4338CA] rounded-lg"
              >
                Get started
              </Link>
            </>
          )}
        </div>
      )}
    </header>
  )
}
