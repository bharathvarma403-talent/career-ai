import { useEffect, useState, useRef, useCallback } from 'react'
import {
  Send,
  Plus,
  Loader2,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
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
  'How can I strengthen my résumé work experience bullets?',
  'Which skills should I prioritize for an AI Engineer role?',
  'Help me quantify impact on a backend project bullet.',
  'What system design topics come up in senior interviews?'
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
          <strong key={i} className="font-semibold text-[#111318]">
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
      <div className="space-y-2 text-sm leading-relaxed text-[#111318]">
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
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 h-[calc(100dvh-56px)] lg:h-dvh min-h-[520px] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-[#E4E4E7] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-lg bg-white border border-[#D4D4D8] text-[#111318] hover:bg-[#F4F4F5] shrink-0"
            aria-label={drawerOpen ? 'Close history sidebar' : 'Open history sidebar'}
            aria-expanded={drawerOpen}
          >
            {drawerOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>

          <h1 className="text-xl sm:text-2xl font-semibold text-[#111318] truncate">Career advisor</h1>
        </div>

        <button type="button" onClick={createNewConversation} className={`${BUTTON_SECONDARY} shrink-0`}>
          <Plus className="w-4 h-4 text-[#4338CA]" aria-hidden="true" />
          <span>New thread</span>
        </button>
      </div>

      {/* Main Layout */}
      <div className="relative flex-1 flex gap-4 overflow-hidden pt-4 min-h-0">
        {drawerOpen && (
          <div
            className="fixed inset-0 z-30 bg-[#111318]/30 md:hidden"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* History & Prompts Sidebar */}
        <aside
          aria-label="Prompts and threads"
          className={`
            fixed md:static inset-y-0 left-0 z-40 md:z-auto
            w-68 lg:w-72 shrink-0 bg-white border border-[#E4E4E7] md:rounded-lg p-3.5 overflow-y-auto space-y-5
            transition-transform duration-200 ease-out
            ${drawerOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
            md:flex flex-col
          `}
        >
          <div className="flex md:hidden items-center justify-between pb-2.5 border-b border-[#E4E4E7]">
            <span className="text-xs font-semibold text-[#111318]">Threads</span>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close sidebar"
              className="p-1.5 rounded-md text-[#6B7280] hover:text-[#111318] hover:bg-[#F4F4F5]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-[#6B7280]">Prompts</div>
            <div className="space-y-1">
              {GUIDED_STARTERS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSendMessage(prompt)}
                  className="w-full text-left px-2.5 py-2 rounded-md bg-[#FAFAFA] hover:bg-[#EEF2FF] border border-[#E4E4E7] hover:border-[#C7D2FE] text-xs text-[#111318] transition-colors flex items-start gap-1.5 disabled:opacity-50"
                >
                  <ChevronRight className="w-3.5 h-3.5 text-[#4338CA] mt-0.5 shrink-0" aria-hidden="true" />
                  <span className="leading-snug">{prompt}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-[#E4E4E7] min-h-0 flex-1 flex flex-col">
            <div className="text-xs font-medium text-[#6B7280]">History ({conversations.length})</div>
            {conversations.length === 0 ? (
              <p className="text-xs text-[#6B7280]">No threads yet.</p>
            ) : (
              <div className="space-y-0.5 overflow-y-auto pr-1">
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
                      className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs truncate transition-colors ${
                        selected
                          ? 'bg-[#EEF2FF] text-[#3730A3] font-medium'
                          : 'text-[#4B5563] hover:text-[#111318] hover:bg-[#F4F4F5]'
                      }`}
                    >
                      {c.title || `Thread #${c.id}`}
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
              <div className="h-full flex items-center justify-center gap-2 text-[#6B7280] text-sm py-12">
                <Loader2 className="w-4 h-4 text-[#4338CA] animate-spin" aria-hidden="true" />
                <span>Loading…</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-3 py-8 max-w-md mx-auto space-y-4">
                <h2 className="text-base font-semibold text-[#111318]">Ask anything about your career</h2>
                <div className="w-full space-y-2 text-left">
                  {GUIDED_STARTERS.slice(0, 2).map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void handleSendMessage(prompt)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAFAFA] hover:bg-[#EEF2FF] border border-[#E4E4E7] hover:border-[#C7D2FE] text-xs text-[#111318] transition-colors text-left"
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
                    className={`max-w-3xl ${isAssistant ? 'mr-auto' : 'ml-auto'}`}
                  >
                    <div
                      className={`px-4 py-3 rounded-lg border min-w-0 ${
                        isAssistant
                          ? 'bg-[#FAFAFA] border-[#E4E4E7]'
                          : 'bg-[#EEF2FF] border-[#C7D2FE]'
                      }`}
                    >
                      <div className="text-xs font-medium text-[#6B7280] mb-1">
                        {isAssistant ? 'Advisor' : 'You'}
                      </div>
                      {formatMessageContent(msg.content)}
                    </div>
                  </div>
                )
              })
            )}

            {sending && (
              <div className="max-w-xs mr-auto" aria-live="polite">
                <div className="px-3.5 py-2.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] flex items-center gap-2 text-xs text-[#4B5563]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4338CA]" aria-hidden="true" />
                  <span>Thinking…</span>
                </div>
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="p-3 sm:p-4 bg-[#FAFAFA] border-t border-[#E4E4E7] shrink-0 space-y-2.5">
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
                placeholder="Ask a question…"
                aria-label="Message career advisor"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-white border border-[#D4D4D8] text-sm text-[#111318] placeholder:text-[#6B7280] focus:outline-none focus:border-[#4338CA] focus:ring-1 focus:ring-[#4338CA] transition-colors resize-none min-h-[48px] max-h-36 leading-relaxed"
              />

              <button
                type="button"
                onClick={() => void handleSendMessage()}
                disabled={!inputMessage.trim() || sending}
                aria-label="Send message"
                className={`${BUTTON_PRIMARY} min-h-[48px] min-w-[48px] px-3`}
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
