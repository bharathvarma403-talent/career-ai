import { useEffect, useState, useRef, useCallback } from 'react'
import {
  Send,
  Plus,
  Loader2,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  User,
  MessageSquare,
  X,
  RotateCcw
} from 'lucide-react'
import { apiRequest, errorMessage } from '../lib/api'
import { AlertBanner, BUTTON_PRIMARY, BUTTON_SECONDARY, Card } from '../components/ui/Primitives'

interface ChatMessage {
  id?: number | string
  role: 'user' | 'assistant'
  content: string
  timestamp?: string
}

interface ConversationItem {
  id: number
  title: string
  created_at: string
  message_count?: number
}

const GUIDED_STARTERS = [
  'How can I tighten my résumé work experience bullets?',
  'Which skills should I prioritize for an AI Engineer role?',
  'Help me rewrite a backend project bullet with measurable impact.',
  'What system design topics should I prepare for senior interviews?'
]

export default function Chatbot() {
  const [conversations, setConversations] = useState<ConversationItem[]>([])
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputMessage, setInputMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const messagesContainerRef = useRef<HTMLDivElement | null>(null)
  const token = localStorage.getItem('token')

  useEffect(() => {
    if (messages.length === 0 && !sending) return
    const container = messagesContainerRef.current
    if (container) {
      container.scrollTop = container.scrollHeight
    }
  }, [messages, sending])

  useEffect(() => {
    if (!drawerOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [drawerOpen])

  const loadMessages = useCallback(async (convId: number) => {
    try {
      const data = await apiRequest<ChatMessage[]>(`/api/chat/conversations/${convId}/messages`)
      if (!Array.isArray(data)) throw new Error('Invalid conversation response. Please retry.')
      setMessages(data)
      setError(null)
    } catch (failure) {
      setMessages([])
      setError(errorMessage(failure))
    }
  }, [])

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      try {
        const list = await apiRequest<ConversationItem[]>('/api/chat/conversations')
        if (!Array.isArray(list)) throw new Error('Invalid conversation list. Please retry.')
        if (!active) return
        setConversations(list)
        if (list[0]) {
          setActiveConversationId(list[0].id)
          await loadMessages(list[0].id)
        }
      } catch (failure) {
        if (active) setError(errorMessage(failure))
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [token, loadMessages])

  const createNewConversation = () => {
    setActiveConversationId(null)
    setMessages([])
    setError(null)
    setDrawerOpen(false)
  }

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputMessage).trim()
    if (!text || sending) return
    setSending(true)
    setError(null)
    setDrawerOpen(false)

    try {
      let id = activeConversationId
      if (id === null) {
        const conversation = await apiRequest<ConversationItem>('/api/chat/conversations', {
          method: 'POST'
        })
        if (!conversation || !Number.isInteger(conversation.id)) {
          throw new Error('Conversation could not be created. Please retry.')
        }
        id = conversation.id
        setActiveConversationId(id)
        setConversations((previous) => [conversation, ...previous])
      }

      const reply = await apiRequest<ChatMessage>(`/api/chat/conversations/${id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: text })
      })

      if (!reply || reply.role !== 'assistant' || typeof reply.content !== 'string' || !reply.content.trim()) {
        throw new Error('Invalid assistant response. Please retry.')
      }

      setMessages((previous) => [...previous, { role: 'user', content: text }, reply])
      setConversations((previous) =>
        previous.map((item) =>
          item.id === id && (!item.title || item.title.toLowerCase() === 'new conversation')
            ? { ...item, title: text.length > 45 ? `${text.slice(0, 45)}…` : text }
            : item
        )
      )
      setInputMessage('')
    } catch (failure) {
      setError(errorMessage(failure))
      setInputMessage(text)
    } finally {
      setSending(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSendMessage()
    }
  }

  const renderStyledText = (text: string) => {
    const parts = text.split(/(\*\*.*?\*\*)/g)
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className="font-semibold text-[#14151A]">
            {part.slice(2, -2)}
          </strong>
        )
      }
      return part
    })
  }

  const formatMessageContent = (content: string) => {
    const lines = content.split('\n')
    return (
      <div className="space-y-2 text-sm leading-relaxed text-[#14151A]">
        {lines.map((line, idx) => {
          const trimmed = line.trim()
          if (!trimmed) return <div key={idx} className="h-1" />

          if (trimmed.startsWith('* ') || trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
            const bulletText = trimmed.replace(/^[*\-•]\s*/, '')
            return (
              <div key={idx} className="flex items-start gap-2 pl-1">
                <span className="text-[#4338CA] mt-0.5 shrink-0" aria-hidden="true">•</span>
                <span>{renderStyledText(bulletText)}</span>
              </div>
            )
          }

          if (/^\d+\.\s/.test(trimmed)) {
            const num = trimmed.match(/^(\d+\.)\s/)?.[1]
            const text = trimmed.replace(/^\d+\.\s/, '')
            return (
              <div key={idx} className="flex items-start gap-2 pl-1">
                <span className="text-[#4338CA] font-semibold tabular-data shrink-0">{num}</span>
                <span>{renderStyledText(text)}</span>
              </div>
            )
          }

          return <p key={idx}>{renderStyledText(line)}</p>
        })}
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 h-[calc(100dvh-76px)] min-h-[540px] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#E6E3DC] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-lg bg-white border border-[#D6D2C9] text-[#14151A] hover:bg-[#F4F2EE] shrink-0"
            aria-label={drawerOpen ? 'Close prompts and history sidebar' : 'Open prompts and history sidebar'}
            aria-expanded={drawerOpen}
          >
            {drawerOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>

          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-semibold text-[#14151A] truncate">Career Advisor</h1>
            <p className="text-xs text-[#666973] truncate">
              Grounded in your saved profile, target role, and latest résumé score
            </p>
          </div>
        </div>

        <button type="button" onClick={createNewConversation} className={`${BUTTON_SECONDARY} shrink-0`}>
          <Plus className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
          <span>New Thread</span>
        </button>
      </div>

      {/* Main Layout */}
      <div className="relative flex-1 flex gap-5 overflow-hidden pt-4 min-h-0">
        {drawerOpen && (
          <div
            className="fixed inset-0 z-30 bg-[#14151A]/35 md:hidden"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* Sidebar */}
        <aside
          aria-label="Suggested prompts and conversation history"
          className={`
            fixed md:static inset-y-0 left-0 z-40 md:z-auto
            w-72 lg:w-80 shrink-0 bg-white border border-[#E6E3DC] md:rounded-xl p-4 overflow-y-auto space-y-5
            transition-transform duration-200 ease-out
            ${drawerOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
            md:flex flex-col
          `}
        >
          <div className="flex md:hidden items-center justify-between pb-3 border-b border-[#E6E3DC]">
            <span className="text-xs font-semibold text-[#14151A]">Prompts & History</span>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close sidebar"
              className="p-1.5 rounded-lg text-[#666973] hover:text-[#14151A] hover:bg-[#F4F2EE]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-[#666973]">Suggested starters</div>
            <div className="space-y-1.5">
              {GUIDED_STARTERS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSendMessage(prompt)}
                  className="w-full text-left p-2.5 rounded-lg bg-[#FAF9F6] hover:bg-[#EEF2FF] border border-[#E6E3DC] hover:border-[#C7D2FE] text-xs text-[#14151A] transition-colors flex items-start gap-2 disabled:opacity-50"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-[#4338CA] mt-0.5 shrink-0" aria-hidden="true" />
                  <span className="leading-snug">{prompt}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-[#E6E3DC] min-h-0 flex-1 flex flex-col">
            <div className="text-xs font-semibold text-[#666973]">Saved threads ({conversations.length})</div>
            {conversations.length === 0 ? (
              <p className="text-xs text-[#666973]">No saved threads yet. Send a message to begin.</p>
            ) : (
              <div className="space-y-1 overflow-y-auto pr-1">
                {conversations.map((c) => {
                  const selected = activeConversationId === c.id
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setActiveConversationId(c.id)
                        void loadMessages(c.id)
                        setDrawerOpen(false)
                      }}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs truncate transition-colors border ${
                        selected
                          ? 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE] font-semibold'
                          : 'bg-transparent text-[#4B4E57] border-transparent hover:text-[#14151A] hover:bg-[#F4F2EE]'
                      }`}
                    >
                      {c.title || `Conversation #${c.id}`}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Main Chat Area */}
        <Card className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4" role="log" aria-live="polite">
            {loading && messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-[#666973] text-sm py-12">
                <Loader2 className="w-5 h-5 text-[#4338CA] animate-spin" aria-hidden="true" />
                <span>Loading conversation…</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-3 py-8 max-w-lg mx-auto space-y-5">
                <div className="w-11 h-11 rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] flex items-center justify-center text-[#4338CA]">
                  <MessageSquare className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-base font-semibold text-[#14151A]">Start a career coaching thread</h2>
                  <p className="text-xs text-[#4B4E57] leading-relaxed">
                    Ask about résumé rewrites, prioritizing missing skills, or interview preparation. Choose a prompt or write your own below.
                  </p>
                </div>
                <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                  {GUIDED_STARTERS.slice(0, 2).map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void handleSendMessage(prompt)}
                      className="p-3 rounded-lg bg-[#FAF9F6] hover:bg-[#EEF2FF] border border-[#E6E3DC] hover:border-[#C7D2FE] text-xs text-[#14151A] transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, index) => {
                const isAssistant = msg.role === 'assistant'
                return (
                  <div
                    key={msg.id ?? index}
                    className={`flex gap-3 max-w-3xl ${
                      isAssistant ? 'mr-auto' : 'ml-auto flex-row-reverse'
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                        isAssistant
                          ? 'bg-[#FAF9F6] border-[#E6E3DC] text-[#4338CA]'
                          : 'bg-[#4338CA] border-[#4338CA] text-white'
                      }`}
                    >
                      {isAssistant ? <MessageSquare className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                    </div>

                    <div
                      className={`p-3.5 sm:p-4 rounded-xl border min-w-0 ${
                        isAssistant
                          ? 'bg-[#FAF9F6] border-[#E6E3DC]'
                          : 'bg-[#EEF2FF] border-[#C7D2FE]'
                      }`}
                    >
                      <div className="text-[11px] font-medium text-[#666973] mb-1">
                        {isAssistant ? 'CareerAI Advisor' : 'You'}
                      </div>
                      {formatMessageContent(msg.content)}
                    </div>
                  </div>
                )
              })
            )}

            {sending && (
              <div className="flex gap-3 max-w-xl mr-auto" aria-live="polite">
                <div className="w-7 h-7 rounded-lg bg-[#FAF9F6] border border-[#E6E3DC] text-[#4338CA] flex items-center justify-center shrink-0">
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E3DC] flex items-center gap-2 text-xs text-[#4B4E57]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4338CA]" aria-hidden="true" />
                  <span>Preparing response…</span>
                </div>
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="p-3 sm:p-4 bg-[#FAF9F6] border-t border-[#E6E3DC] shrink-0 space-y-2.5">
            {error && (
              <AlertBanner
                tone="error"
                action={
                  inputMessage.trim() ? (
                    <button
                      type="button"
                      onClick={() => void handleSendMessage()}
                      disabled={sending}
                      className={BUTTON_SECONDARY}
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Retry</span>
                    </button>
                  ) : undefined
                }
              >
                {error}
              </AlertBanner>
            )}

            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about résumé bullet edits, skill priorities, or interview prep…"
                aria-label="Message CareerAI advisor"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-white border border-[#D6D2C9] text-sm text-[#14151A] placeholder:text-[#666973] focus:outline-none focus:border-[#4338CA] transition-colors resize-none min-h-[52px] max-h-36 leading-relaxed"
              />

              <button
                type="button"
                onClick={() => void handleSendMessage()}
                disabled={!inputMessage.trim() || sending}
                aria-label="Send message"
                className={`${BUTTON_PRIMARY} min-h-[48px] min-w-[48px] px-3.5`}
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="text-[11px] text-[#666973] hidden sm:block">
              Press Enter to send, Shift + Enter for a new line.
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
