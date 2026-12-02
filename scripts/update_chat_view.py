from pathlib import Path
root = Path(__file__).resolve().parents[1]
path = root / 'frontend/src/pages/Chatbot.tsx'
source = path.read_text(encoding='utf-8')
source = source.replace('useEffect, useState, useRef', 'useEffect, useState, useRef, useCallback')
source = source.replace("import { apiRequest }", "import { apiRequest, errorMessage }")
start = source.index('function getSmartCareerAdvice(')
end = source.index('export default function Chatbot()', start)
source = source[:start] + source[end:]
start = source.index('  useEffect(() => {\n    async function initChat()')
end = source.index('  const handleKeyDown', start)
source = source[:start] + '''  const loadMessages = useCallback(async (convId: number) => {
    try {
      const data = await apiRequest<ChatMessage[]>(`/api/chat/conversations/${convId}/messages`)
      if (!Array.isArray(data)) throw new Error('Invalid conversation response. Please retry.')
      setMessages(data)
      setError(null)
    } catch (failure) { setMessages([]); setError(errorMessage(failure)) }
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
        if (list[0]) { setActiveConversationId(list[0].id); await loadMessages(list[0].id) }
      } catch (failure) { if (active) setError(errorMessage(failure)) }
      finally { if (active) setLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [token, loadMessages])

  const createNewConversation = () => {
    setActiveConversationId(null)
    setMessages([])
    setError(null)
    setSidebarOpen(false)
  }

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputMessage).trim()
    if (!text || sending) return
    setSending(true)
    setError(null)
    try {
      let id = activeConversationId
      if (id === null) {
        const conversation = await apiRequest<ConversationItem>('/api/chat/conversations', {method: 'POST'})
        if (!conversation || !Number.isInteger(conversation.id)) throw new Error('Conversation could not be created. Please retry.')
        id = conversation.id
        setActiveConversationId(id)
        setConversations(previous => [conversation, ...previous])
      }
      const reply = await apiRequest<ChatMessage>(`/api/chat/conversations/${id}/messages`, {
        method: 'POST', body: JSON.stringify({content: text})
      })
      if (!reply || reply.role !== 'assistant' || typeof reply.content !== 'string' || !reply.content.trim()) {
        throw new Error('Invalid assistant response. Please retry.')
      }
      setMessages(previous => [...previous, {role: 'user', content: text}, reply])
      setInputMessage('')
    } catch (failure) { setError(errorMessage(failure)); setInputMessage(text) }
    finally { setSending(false) }
  }

''' + source[end:]
source = source.replace(r'[\*\-•]', r'[*\-•]')
path.write_text(source, encoding='utf-8')

path = root / 'frontend/src/pages/UserProfile.tsx'
source = path.read_text(encoding='utf-8').replace("import { apiRequest }", "import { apiRequest, errorMessage }")
source = source.replace("    // Save to local persistence immediately\n    localStorage.setItem('career_ai_profile', JSON.stringify(profile))\n", '')
source = source.replace("    } catch (err: any) {\n      setHasUnsavedChanges(false)\n      setStatusMessage({\n        type: 'success',\n        text: 'Profile saved locally in your browser.'\n      })", "    } catch (failure) {\n      setStatusMessage({type: 'error', text: errorMessage(failure)})")
path.write_text(source, encoding='utf-8')
