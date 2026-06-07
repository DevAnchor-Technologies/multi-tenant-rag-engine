import React, { useState, useRef, useEffect } from "react";
import { useQueryDocuments, useGetQueryHistory } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent } from "@/components/ui/card";
import { Send, FileText, Bot, User, CornerDownLeft, Download } from "lucide-react";
import type { SourceChunk } from "@workspace/api-client-react";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceChunk[];
}

export default function ChatInterface() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  
  const queryDocs = useQueryDocuments();
  const { data: history } = useGetQueryHistory();

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || queryDocs.isPending) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input
    };

    setMessages(prev => [...prev, userMessage]);
    setInput("");

    queryDocs.mutate({
      data: {
        query: userMessage.content,
        session_id: sessionId
      }
    }, {
      onSuccess: (data) => {
        if (data.session_id) {
          setSessionId(data.session_id);
        }
        
        const assistantMessage: Message = {
          id: Date.now().toString() + "-ai",
          role: "assistant",
          content: data.answer,
          sources: data.sources
        };
        
        setMessages(prev => [...prev, assistantMessage]);
      }
    });
  };

  return (
    <div className="flex flex-col h-full bg-background relative">
      {messages.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center max-w-2xl mx-auto w-full">
          <div className="h-16 w-16 bg-primary/10 rounded-2xl flex items-center justify-center mb-6">
            <Bot className="h-8 w-8 text-primary" />
          </div>
          <h2 className="text-2xl font-semibold mb-2">How can I help you today?</h2>
          <p className="text-muted-foreground mb-8">
            Ask any question about your company's documents. I'll analyze the content and provide an answer with exact citations.
          </p>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
            {[
              "Summarize our latest all-hands meeting",
              "What is the company policy on remote work?",
              "Who is the point of contact for IT support?",
              "Extract key action items from the Q3 report"
            ].map((suggestion, i) => (
              <Card key={i} className="cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => setInput(suggestion)}>
                <CardContent className="p-4 text-sm text-left text-muted-foreground">
                  {suggestion}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : (
        <ScrollArea className="flex-1 p-4 md:p-6" ref={scrollRef}>
          <div className="max-w-3xl mx-auto flex flex-col gap-6 pb-24">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex gap-4 ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                {msg.role === "assistant" && (
                  <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-1">
                    <Bot className="h-4 w-4 text-primary" />
                  </div>
                )}
                
                <div className={`flex flex-col gap-2 max-w-[85%] ${msg.role === "user" ? "items-end" : "items-start"}`}>
                  <div className={`px-4 py-3 rounded-2xl ${msg.role === "user" ? "bg-primary text-primary-foreground rounded-tr-sm" : "bg-muted rounded-tl-sm"}`}>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.content}</p>
                  </div>
                  
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="flex flex-col gap-2 mt-1 w-full">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Sources</p>
                      <div className="flex flex-wrap gap-2">
                        {msg.sources.map((source, i) => (
                          <div key={i} className="flex items-center gap-1.5 px-2 py-1 bg-card border rounded-md text-xs hover:bg-accent transition-colors">
                            <FileText className="h-3 w-3 text-muted-foreground" />
                            <span className="truncate max-w-[150px] font-medium">{source.document_name}</span>
                            {source.download_url && (
                              <a href={source.download_url} target="_blank" rel="noopener noreferrer" className="ml-1 text-primary hover:text-primary/80">
                                <Download className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                
                {msg.role === "user" && (
                  <div className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center shrink-0 mt-1">
                    <User className="h-4 w-4 text-secondary-foreground" />
                  </div>
                )}
              </div>
            ))}
            {queryDocs.isPending && (
              <div className="flex gap-4 justify-start">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-1">
                  <Bot className="h-4 w-4 text-primary" />
                </div>
                <div className="px-4 py-3 rounded-2xl bg-muted rounded-tl-sm flex items-center gap-1">
                  <span className="h-1.5 w-1.5 bg-primary/40 rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></span>
                  <span className="h-1.5 w-1.5 bg-primary/60 rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></span>
                  <span className="h-1.5 w-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></span>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      )}

      <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-background via-background to-transparent">
        <div className="max-w-3xl mx-auto relative">
          <form onSubmit={handleSubmit} className="relative flex items-center">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question..."
              className="pr-12 h-14 rounded-2xl bg-card border-2 shadow-sm text-base"
              disabled={queryDocs.isPending}
            />
            <Button 
              type="submit" 
              size="icon" 
              className="absolute right-2 h-10 w-10 rounded-xl"
              disabled={!input.trim() || queryDocs.isPending}
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
          <div className="text-center mt-2">
            <span className="text-xs text-muted-foreground flex items-center justify-center gap-1">
              DocuQuery can make mistakes. Verify important info.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
