import { Link } from 'react-router-dom'

const copyrightYear = new Date().getFullYear()

export default function Footer() {
  return (
    <footer className="border-t border-[#E4E4E7] bg-[#FAFAFA] text-[#6B7280] text-xs mt-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <span>© {copyrightYear} CareerAI</span>
        <nav aria-label="Footer navigation" className="flex items-center gap-5">
          <Link to="/" className="hover:text-[#111318] transition-colors">
            Home
          </Link>
          <Link to="/login" className="hover:text-[#111318] transition-colors">
            Sign in
          </Link>
          <Link to="/register" className="hover:text-[#111318] transition-colors">
            Create account
          </Link>
        </nav>
      </div>
    </footer>
  )
}
