import { Link } from 'react-router-dom'
import BrandMark from './BrandMark'

const copyrightYear = new Date().getFullYear()

export default function Footer() {
  const token = localStorage.getItem('token')

  return (
    <footer className="border-t border-[#E6E3DC] bg-[#F4F2EE] text-[#4B4E57] text-xs mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <BrandMark to={token ? '/dashboard' : '/'} />
            <p className="text-[#666973] text-xs">
              Personal career workspace for résumé diagnostics, role planning, and interview readiness.
            </p>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#4B4E57]">
            {token ? (
              <>
                <Link to="/dashboard" className="hover:text-[#14151A] transition-colors">
                  Dashboard
                </Link>
                <Link to="/upload" className="hover:text-[#14151A] transition-colors">
                  Résumé
                </Link>
                <Link to="/career" className="hover:text-[#14151A] transition-colors">
                  Roles & Skills
                </Link>
                <Link to="/chat" className="hover:text-[#14151A] transition-colors">
                  Advisor
                </Link>
                <Link to="/profile" className="hover:text-[#14151A] transition-colors">
                  Profile
                </Link>
              </>
            ) : (
              <>
                <Link to="/" className="hover:text-[#14151A] transition-colors">
                  Overview
                </Link>
                <Link to="/login" className="hover:text-[#14151A] transition-colors">
                  Sign In
                </Link>
                <Link to="/register" className="hover:text-[#14151A] transition-colors">
                  Create Account
                </Link>
              </>
            )}
          </nav>

          <div className="text-[11px] text-[#666973] sm:text-right">
            © {copyrightYear} CareerAI.
          </div>
        </div>
      </div>
    </footer>
  )
}
