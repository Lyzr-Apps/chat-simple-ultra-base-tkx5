'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent, extractText } from '@/lib/aiAgent'
import { useLyzrAgentEvents } from '@/lib/lyzrAgentEvents'
import { AgentActivityPanel } from '@/components/AgentActivityPanel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { IoSend, IoAdd, IoSearch, IoPeople, IoClose, IoHashOutline, IoMenu } from 'react-icons/io5'

// ──────────────────────────────────────────────
// Constants
// ──────────────────────────────────────────────

const CHAT_AGENT_ID = '6995838f1ca5cd36a5c31ac6'

// ──────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────

interface Member {
  id: string
  name: string
  avatar: string
  color: string
  isOnline: boolean
}

interface Channel {
  id: string
  name: string
  description: string
  members: Member[]
  unread: number
}

interface Message {
  id: string
  channelId: string
  senderId: string
  senderName: string
  content: string
  timestamp: string
  isUser: boolean
  isError?: boolean
}

// ──────────────────────────────────────────────
// Default Data
// ──────────────────────────────────────────────

const DEFAULT_MEMBERS: Member[] = [
  { id: 'user-1', name: 'You', avatar: 'YO', color: '#4A90D9', isOnline: true },
  { id: 'user-2', name: 'Sarah Chen', avatar: 'SC', color: '#E57373', isOnline: true },
  { id: 'user-3', name: 'Mike Johnson', avatar: 'MJ', color: '#81C784', isOnline: false },
  { id: 'user-4', name: 'Alex Rivera', avatar: 'AR', color: '#FFB74D', isOnline: true },
  { id: 'user-5', name: 'Priya Patel', avatar: 'PP', color: '#BA68C8', isOnline: false },
]

const AGENT_MEMBER: Member = {
  id: 'agent-1',
  name: 'Chat Agent',
  avatar: 'CA',
  color: '#5C6BC0',
  isOnline: true,
}

const DEFAULT_CHANNELS: Channel[] = [
  { id: 'ch-general', name: 'general', description: 'General team discussion', members: [DEFAULT_MEMBERS[0], DEFAULT_MEMBERS[1], DEFAULT_MEMBERS[2], AGENT_MEMBER], unread: 0 },
  { id: 'ch-projects', name: 'projects', description: 'Project updates and tracking', members: [DEFAULT_MEMBERS[0], DEFAULT_MEMBERS[3], AGENT_MEMBER], unread: 2 },
  { id: 'ch-random', name: 'random', description: 'Off-topic conversations', members: [DEFAULT_MEMBERS[0], DEFAULT_MEMBERS[1], DEFAULT_MEMBERS[4], AGENT_MEMBER], unread: 0 },
  { id: 'ch-design', name: 'design', description: 'Design discussions', members: [DEFAULT_MEMBERS[0], DEFAULT_MEMBERS[3], AGENT_MEMBER], unread: 5 },
  { id: 'ch-engineering', name: 'engineering', description: 'Engineering updates', members: [DEFAULT_MEMBERS[0], DEFAULT_MEMBERS[2], AGENT_MEMBER], unread: 1 },
]

function getInitialTimestamp(minutesAgo: number): string {
  const d = new Date()
  d.setMinutes(d.getMinutes() - minutesAgo)
  return d.toISOString()
}

const SAMPLE_MESSAGES: Message[] = [
  { id: 'msg-1', channelId: 'ch-general', senderId: 'user-2', senderName: 'Sarah Chen', content: 'Good morning team! Just pushed the latest design updates to the staging branch.', timestamp: getInitialTimestamp(45), isUser: false },
  { id: 'msg-2', channelId: 'ch-general', senderId: 'user-1', senderName: 'You', content: 'Great work Sarah! I will review them after standup.', timestamp: getInitialTimestamp(40), isUser: true },
  { id: 'msg-3', channelId: 'ch-general', senderId: 'user-3', senderName: 'Mike Johnson', content: 'The CI pipeline is green. We can deploy whenever ready.', timestamp: getInitialTimestamp(30), isUser: false },
  { id: 'msg-4', channelId: 'ch-general', senderId: 'user-1', senderName: 'You', content: 'Perfect. Let us aim for end of day deployment.', timestamp: getInitialTimestamp(25), isUser: true },
]

// ──────────────────────────────────────────────
// Markdown Renderer
// ──────────────────────────────────────────────

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      <span key={i}>{part}</span>
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-2 mb-0.5">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-2 mb-0.5">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-3 mb-1">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm leading-relaxed">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm leading-relaxed">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm leading-relaxed">{formatInline(line)}</p>
      })}
    </div>
  )
}

// ──────────────────────────────────────────────
// Helper: Format timestamp
// ──────────────────────────────────────────────

function formatTime(isoString: string): string {
  try {
    const d = new Date(isoString)
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
  } catch {
    return ''
  }
}

// ──────────────────────────────────────────────
// Sub-components
// ──────────────────────────────────────────────

function AvatarCircle({ avatar, color, size = 'md' }: { avatar: string; color: string; size?: 'sm' | 'md' | 'lg' }) {
  const sizeClasses = size === 'sm' ? 'w-7 h-7 text-[10px]' : size === 'lg' ? 'w-10 h-10 text-sm' : 'w-8 h-8 text-xs'
  return (
    <div className={cn('rounded-full flex items-center justify-center font-semibold text-white flex-shrink-0', sizeClasses)} style={{ backgroundColor: color }}>
      {avatar}
    </div>
  )
}

function TypingIndicator() {
  return (
    <div className="flex items-end gap-3 px-5 py-2">
      <AvatarCircle avatar={AGENT_MEMBER.avatar} color={AGENT_MEMBER.color} />
      <div className="glass rounded-2xl rounded-bl-md px-4 py-3 shadow-sm max-w-[70%]">
        <p className="text-xs font-medium text-muted-foreground mb-1">{AGENT_MEMBER.name}</p>
        <div className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '0ms' }} />
          <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '150ms' }} />
          <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
      </div>
    </div>
  )
}

function MessageBubble({ message, showAvatar }: { message: Message; showAvatar: boolean }) {
  const member = DEFAULT_MEMBERS.find(m => m.id === message.senderId) || AGENT_MEMBER

  if (message.isUser) {
    return (
      <div className="flex items-end gap-3 px-5 py-1 justify-end">
        <div className="max-w-[70%]">
          <div className="flex items-center gap-2 justify-end mb-0.5">
            <span className="text-[10px] text-muted-foreground">{formatTime(message.timestamp)}</span>
          </div>
          <div className="bg-primary text-primary-foreground rounded-2xl rounded-br-md px-4 py-2.5 shadow-sm">
            <div className="text-sm leading-relaxed">{renderMarkdown(message.content)}</div>
          </div>
        </div>
        {showAvatar && <AvatarCircle avatar={member.avatar} color={member.color} />}
        {!showAvatar && <div className="w-8" />}
      </div>
    )
  }

  return (
    <div className="flex items-end gap-3 px-5 py-1">
      {showAvatar ? <AvatarCircle avatar={member.avatar} color={member.color} /> : <div className="w-8" />}
      <div className="max-w-[70%]">
        {showAvatar && (
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-xs font-semibold text-foreground">{message.senderName}</span>
            <span className="text-[10px] text-muted-foreground">{formatTime(message.timestamp)}</span>
          </div>
        )}
        <div className={cn('glass rounded-2xl rounded-bl-md px-4 py-2.5 shadow-sm', message.isError && 'border border-destructive/30 bg-destructive/5')}>
          <div className={cn('text-sm leading-relaxed', message.isError ? 'text-destructive' : 'text-foreground')}>
            {renderMarkdown(message.content)}
          </div>
        </div>
      </div>
    </div>
  )
}

// ──────────────────────────────────────────────
// Main Page Component
// ──────────────────────────────────────────────

export default function Page() {
  // State
  const [channels, setChannels] = useState<Channel[]>(DEFAULT_CHANNELS)
  const [activeChannelId, setActiveChannelId] = useState<string>('ch-general')
  const [messages, setMessages] = useState<Message[]>(SAMPLE_MESSAGES)
  const [inputValue, setInputValue] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [showNewChannelDialog, setShowNewChannelDialog] = useState(false)
  const [newChannelName, setNewChannelName] = useState('')
  const [newChannelDesc, setNewChannelDesc] = useState('')
  const [showMemberSheet, setShowMemberSheet] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showAgentPanel, setShowAgentPanel] = useState(false)
  const [sessionId, setSessionId] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Agent activity monitoring
  const agentActivity = useLyzrAgentEvents(sessionId)

  // Derived
  const activeChannel = channels.find(ch => ch.id === activeChannelId)
  const channelMessages = messages.filter(m => m.channelId === activeChannelId)
  const filteredChannels = channels.filter(ch => ch.name.toLowerCase().includes(searchQuery.toLowerCase()))

  // Auto-scroll to bottom
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [channelMessages.length, scrollToBottom])

  // Send message handler
  const handleSend = async () => {
    const text = inputValue.trim()
    if (!text || isLoading) return

    const userMsg: Message = {
      id: `msg-${Date.now()}`,
      channelId: activeChannelId,
      senderId: 'user-1',
      senderName: 'You',
      content: text,
      timestamp: new Date().toISOString(),
      isUser: true,
    }

    setMessages(prev => [...prev, userMsg])
    setInputValue('')
    setIsLoading(true)

    // Set session and begin agent activity monitoring
    setSessionId(activeChannelId)
    agentActivity.setProcessing(true)

    try {
      const result = await callAIAgent(text, CHAT_AGENT_ID, { session_id: activeChannelId })

      let responseText = ''
      if (result.success) {
        responseText = result?.response?.result?.response ?? extractText(result.response) ?? ''
      } else {
        responseText = result?.error ?? result?.response?.message ?? 'Something went wrong. Please try again.'
      }

      const agentMsg: Message = {
        id: `msg-${Date.now() + 1}`,
        channelId: activeChannelId,
        senderId: 'agent-1',
        senderName: 'Chat Agent',
        content: responseText || 'No response received.',
        timestamp: new Date().toISOString(),
        isUser: false,
        isError: !result.success,
      }

      setMessages(prev => [...prev, agentMsg])
    } catch {
      const errorMsg: Message = {
        id: `msg-${Date.now() + 1}`,
        channelId: activeChannelId,
        senderId: 'agent-1',
        senderName: 'Chat Agent',
        content: 'Failed to connect to the agent. Please check your connection and try again.',
        timestamp: new Date().toISOString(),
        isUser: false,
        isError: true,
      }
      setMessages(prev => [...prev, errorMsg])
    } finally {
      setIsLoading(false)
      agentActivity.setProcessing(false)
    }
  }

  // Handle Enter key
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  // Switch channel
  const handleChannelSelect = (channelId: string) => {
    setActiveChannelId(channelId)
    // Clear unread for selected channel
    setChannels(prev => prev.map(ch => ch.id === channelId ? { ...ch, unread: 0 } : ch))
    setSidebarOpen(false)
  }

  // Create new channel
  const handleCreateChannel = () => {
    const name = newChannelName.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
    if (!name) return

    const newChannel: Channel = {
      id: `ch-${name}-${Date.now()}`,
      name,
      description: newChannelDesc.trim() || `Discussion about ${name}`,
      members: [DEFAULT_MEMBERS[0], AGENT_MEMBER],
      unread: 0,
    }

    setChannels(prev => [...prev, newChannel])
    setActiveChannelId(newChannel.id)
    setNewChannelName('')
    setNewChannelDesc('')
    setShowNewChannelDialog(false)
  }

  // Group messages by sender for avatar display
  const shouldShowAvatar = (msg: Message, idx: number): boolean => {
    if (idx === 0) return true
    const prevMessages = channelMessages.filter((_, i) => i < idx)
    const prev = prevMessages[prevMessages.length - 1]
    if (!prev) return true
    return prev.senderId !== msg.senderId
  }

  return (
    <TooltipProvider>
      <div className="h-screen w-screen overflow-hidden font-sans tracking-tight" style={{ background: 'linear-gradient(135deg, hsl(210 20% 97%) 0%, hsl(220 25% 95%) 35%, hsl(200 20% 96%) 70%, hsl(230 15% 97%) 100%)' }}>
        <div className="flex h-full">

          {/* ── Mobile Sidebar Overlay ── */}
          {sidebarOpen && (
            <div className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm md:hidden" onClick={() => setSidebarOpen(false)} />
          )}

          {/* ── Channel Sidebar ── */}
          <aside className={cn('flex flex-col h-full border-r border-border bg-white/60 backdrop-blur-xl w-72 flex-shrink-0 transition-transform duration-300 z-50', 'fixed md:relative md:translate-x-0', sidebarOpen ? 'translate-x-0' : '-translate-x-full')}>
            {/* Sidebar Header */}
            <div className="px-5 pt-5 pb-3">
              <div className="flex items-center justify-between mb-4">
                <h1 className="text-lg font-semibold text-foreground tracking-tight">TeamChat</h1>
                <Button variant="ghost" size="icon" className="md:hidden h-8 w-8" onClick={() => setSidebarOpen(false)}>
                  <IoClose className="w-5 h-5" />
                </Button>
              </div>
              <div className="relative">
                <IoSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input placeholder="Search channels..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9 h-9 text-sm bg-white/80 border-border/60" />
              </div>
            </div>

            <Separator className="opacity-60" />

            {/* Channel List */}
            <div className="flex-1 overflow-y-auto custom-scrollbar py-2 px-2">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground px-3 py-2">Channels</p>
              {filteredChannels.map(ch => (
                <Tooltip key={ch.id}>
                  <TooltipTrigger asChild>
                    <button onClick={() => handleChannelSelect(ch.id)} className={cn('w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-all duration-200 group', ch.id === activeChannelId ? 'bg-accent text-accent-foreground font-medium shadow-sm' : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground')}>
                      <IoHashOutline className="w-4 h-4 flex-shrink-0 opacity-60" />
                      <span className="truncate flex-1 text-left">{ch.name}</span>
                      {ch.unread > 0 && (
                        <Badge variant="default" className="h-5 min-w-[20px] px-1.5 text-[10px] font-semibold bg-primary text-primary-foreground">{ch.unread}</Badge>
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="text-xs">{ch.description}</TooltipContent>
                </Tooltip>
              ))}
            </div>

            {/* New Channel FAB */}
            <div className="p-3">
              <Button onClick={() => setShowNewChannelDialog(true)} variant="outline" className="w-full h-9 text-sm gap-2 bg-white/70 hover:bg-white border-border/60">
                <IoAdd className="w-4 h-4" />
                New Channel
              </Button>
            </div>

            {/* Agent Info */}
            <div className="px-4 pb-4">
              <div className="glass rounded-xl p-3">
                <div className="flex items-center gap-2 mb-1.5">
                  <div className="w-2 h-2 rounded-full bg-green-500" />
                  <span className="text-xs font-medium text-foreground">Chat Agent</span>
                </div>
                <p className="text-[10px] text-muted-foreground leading-snug">AI-powered assistant in every channel. Ask questions, get help, and collaborate.</p>
                <button onClick={() => setShowAgentPanel(!showAgentPanel)} className="text-[10px] text-primary font-medium mt-1.5 hover:underline">
                  {showAgentPanel ? 'Hide Activity' : 'View Activity'}
                </button>
              </div>
            </div>
          </aside>

          {/* ── Main Chat Area ── */}
          <main className="flex-1 flex flex-col h-full min-w-0">
            {/* Channel Header */}
            <header className="flex items-center gap-3 px-4 py-3 border-b border-border bg-white/60 backdrop-blur-xl flex-shrink-0">
              <Button variant="ghost" size="icon" className="md:hidden h-8 w-8 flex-shrink-0" onClick={() => setSidebarOpen(true)}>
                <IoMenu className="w-5 h-5" />
              </Button>
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <IoHashOutline className="w-5 h-5 text-muted-foreground flex-shrink-0" />
                <h2 className="text-base font-semibold text-foreground truncate">{activeChannel?.name ?? 'Channel'}</h2>
                <Separator orientation="vertical" className="h-5 mx-1 hidden sm:block" />
                <p className="text-xs text-muted-foreground truncate hidden sm:block">{activeChannel?.description ?? ''}</p>
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-foreground h-8 flex-shrink-0" onClick={() => setShowMemberSheet(true)}>
                    <IoPeople className="w-4 h-4" />
                    <span className="text-xs">{activeChannel?.members?.length ?? 0}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>View members</TooltipContent>
              </Tooltip>
            </header>

            {/* Messages + Agent Panel Container */}
            <div className="flex-1 flex min-h-0">
              {/* Message Thread */}
              <div className="flex-1 flex flex-col min-w-0">
                <ScrollArea className="flex-1">
                  <div className="py-4 min-h-full flex flex-col justify-end">
                    {channelMessages.length === 0 && !isLoading ? (
                      <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
                        <div className="w-14 h-14 rounded-2xl bg-accent flex items-center justify-center mb-4">
                          <IoHashOutline className="w-7 h-7 text-muted-foreground" />
                        </div>
                        <h3 className="text-base font-semibold text-foreground mb-1">Welcome to #{activeChannel?.name ?? 'channel'}</h3>
                        <p className="text-sm text-muted-foreground max-w-sm">No messages yet -- start the conversation! The Chat Agent is here to help.</p>
                      </div>
                    ) : (
                      channelMessages.map((msg, idx) => (
                        <MessageBubble key={msg.id} message={msg} showAvatar={shouldShowAvatar(msg, idx)} />
                      ))
                    )}
                    {isLoading && <TypingIndicator />}
                    <div ref={messagesEndRef} />
                  </div>
                </ScrollArea>

                {/* Message Input Bar */}
                <div className="px-4 pb-4 pt-2 flex-shrink-0">
                  <div className="glass rounded-2xl shadow-md flex items-end gap-2 p-2">
                    <Textarea ref={textareaRef} placeholder={`Message #${activeChannel?.name ?? 'channel'}...`} value={inputValue} onChange={(e) => setInputValue(e.target.value)} onKeyDown={handleKeyDown} disabled={isLoading} rows={1} className="flex-1 resize-none border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-sm min-h-[36px] max-h-[120px] py-2 px-3 placeholder:text-muted-foreground/60" />
                    <Button onClick={handleSend} disabled={isLoading || !inputValue.trim()} size="icon" className="h-9 w-9 rounded-xl flex-shrink-0 transition-all duration-200">
                      {isLoading ? (
                        <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                      ) : (
                        <IoSend className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                </div>
              </div>

              {/* Agent Activity Panel (right side) */}
              {showAgentPanel && (
                <div className="w-72 border-l border-border bg-white/40 backdrop-blur-xl flex-shrink-0 hidden lg:flex flex-col">
                  <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-foreground">Agent Activity</h3>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setShowAgentPanel(false)}>
                      <IoClose className="w-4 h-4" />
                    </Button>
                  </div>
                  <ScrollArea className="flex-1">
                    <div className="p-3">
                      <AgentActivityPanel
                        isConnected={agentActivity.isConnected}
                        events={agentActivity.events}
                        thinkingEvents={agentActivity.thinkingEvents}
                        lastThinkingMessage={agentActivity.lastThinkingMessage}
                        activeAgentId={agentActivity.activeAgentId}
                        activeAgentName={agentActivity.activeAgentName}
                        isProcessing={agentActivity.isProcessing}
                        className="border-0 shadow-none bg-transparent"
                      />
                    </div>
                  </ScrollArea>
                </div>
              )}
            </div>
          </main>
        </div>

        {/* ── New Channel Dialog ── */}
        <Dialog open={showNewChannelDialog} onOpenChange={setShowNewChannelDialog}>
          <DialogContent className="glass sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-lg font-semibold">Create a Channel</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">Channel Name *</label>
                <div className="relative">
                  <IoHashOutline className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="e.g. marketing" value={newChannelName} onChange={(e) => setNewChannelName(e.target.value)} className="pl-9 bg-white/80" onKeyDown={(e) => { if (e.key === 'Enter') handleCreateChannel() }} />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">Description</label>
                <Input placeholder="What is this channel about?" value={newChannelDesc} onChange={(e) => setNewChannelDesc(e.target.value)} className="bg-white/80" />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowNewChannelDialog(false)} className="bg-white/70">Cancel</Button>
              <Button onClick={handleCreateChannel} disabled={!newChannelName.trim()}>Create Channel</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ── Member Sheet ── */}
        <Sheet open={showMemberSheet} onOpenChange={setShowMemberSheet}>
          <SheetContent className="glass w-80">
            <SheetHeader>
              <SheetTitle className="text-base font-semibold">Members ({activeChannel?.members?.length ?? 0})</SheetTitle>
            </SheetHeader>
            <div className="mt-4 space-y-1">
              {Array.isArray(activeChannel?.members) && activeChannel.members.map(member => (
                <div key={member.id} className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-accent/50 transition-colors">
                  <div className="relative">
                    <AvatarCircle avatar={member.avatar} color={member.color} size="md" />
                    <span className={cn('absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white', member.isOnline ? 'bg-green-500' : 'bg-gray-300')} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{member.name}</p>
                    <p className="text-[10px] text-muted-foreground">{member.isOnline ? 'Online' : 'Offline'}</p>
                  </div>
                </div>
              ))}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </TooltipProvider>
  )
}
