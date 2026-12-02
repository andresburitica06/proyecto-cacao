import { useEffect, useRef, useState } from 'react';
import { Bot, Leaf, MessageCircle, Send, Sparkles, X } from 'lucide-react';
import type { Finca } from '../types';
import { sendCacaoAssistantMessage } from '../services/api';
import type { CacaoAssistantHistoryItem } from '../services/api';

interface AsistenteCacaoChatProps {
  token: string;
  fincas: Finca[];
  defaultFincaId: string | null;
}

interface ChatMessage {
  id: number;
  role: 'user' | 'model';
  texto: string;
}

const suggestedQuestions = [
  '¿Cómo está mi inventario hoy?',
  '¿Qué labores tengo pendientes?',
  'Consejos para mejorar el secado'
];

export function AsistenteCacaoChat({ token, fincas, defaultFincaId }: AsistenteCacaoChatProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedFarmId, setSelectedFarmId] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState('');
  const nextMessageId = useRef(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelectedFarmId((current) => {
      if (fincas.some((finca) => finca.id === current)) return current;
      if (defaultFincaId && fincas.some((finca) => finca.id === defaultFincaId)) return defaultFincaId;
      return fincas[0]?.id || '';
    });
  }, [defaultFincaId, fincas]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending, error]);

  const selectedFarm = fincas.find((finca) => finca.id === selectedFarmId);

  const handleFarmChange = (farmId: string) => {
    setSelectedFarmId(farmId);
    setMessages([]);
    setError('');
  };

  const handleSend = async (text = messageInput) => {
    const message = text.trim();
    if (!message || isSending) return;

    const history: CacaoAssistantHistoryItem[] = messages.slice(-12).map(({ role, texto }) => ({ role, texto }));
    setMessages((current) => [...current, { id: nextMessageId.current++, role: 'user', texto: message }]);
    setMessageInput('');
    setError('');
    setIsSending(true);

    try {
      const response = await sendCacaoAssistantMessage(token, {
        mensaje: message,
        historial: history,
        id_finca: selectedFarmId ? Number(selectedFarmId) : null
      });
      setMessages((current) => [...current, {
        id: nextMessageId.current++,
        role: 'model',
        texto: response.respuesta
      }]);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'No fue posible enviar el mensaje.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      {isOpen && (
        <section
          aria-label="Asistente de cacao"
          className="fixed bottom-24 right-4 z-[60] flex h-[min(680px,calc(100vh-7rem))] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-[#E6DDD0] bg-[#FFFEFC] shadow-2xl"
        >
          <header className="flex items-center justify-between gap-3 bg-[#005F3C] px-4 py-3 text-white">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/15">
                <Leaf className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-bold leading-tight">Asistente de Cacao</h2>
                <p className="truncate text-xs text-emerald-100">
                  {selectedFarm ? `Datos de ${selectedFarm.nombre}` : 'Consejos para tu cultivo'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded-lg p-2 text-white/90 transition-colors hover:bg-white/15"
              aria-label="Cerrar asistente"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </header>

          {fincas.length > 1 && (
            <label className="border-b border-stone-200 px-4 py-2 text-xs font-semibold text-stone-600">
              Finca para consultar
              <select
                value={selectedFarmId}
                onChange={(event) => handleFarmChange(event.target.value)}
                disabled={isSending}
                className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
              >
                {fincas.map((finca) => (
                  <option key={finca.id} value={finca.id}>{finca.nombre}</option>
                ))}
              </select>
            </label>
          )}

          <div className="flex-1 space-y-3 overflow-y-auto bg-[#FAF8F3] p-4" aria-live="polite">
            {messages.length === 0 ? (
              <div className="rounded-xl border border-emerald-100 bg-white p-3 text-sm leading-relaxed text-stone-700">
                <div className="mb-1 flex items-center gap-2 font-bold text-[#005F3C]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  ¿En qué te puedo ayudar?
                </div>
                Puedo orientarte con el cultivo y consultar la información actual de tu finca.
                <div className="mt-3 flex flex-wrap gap-2">
                  {suggestedQuestions.map((question) => (
                    <button
                      type="button"
                      key={question}
                      disabled={isSending}
                      onClick={() => void handleSend(question)}
                      className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-left text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            ) : messages.map((message) => (
              <div
                key={message.id}
                className={`flex items-end gap-2 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {message.role === 'model' && (
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-100 text-[#005F3C]">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </span>
                )}
                <p className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  message.role === 'user'
                    ? 'rounded-br-sm bg-[#005F3C] text-white'
                    : 'rounded-bl-sm border border-stone-200 bg-white text-stone-800'
                }`}>
                  {message.texto}
                </p>
              </div>
            ))}

            {isSending && (
              <div className="flex items-center gap-2 text-sm text-stone-600" role="status">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-100 text-[#005F3C]">
                  <Bot className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="rounded-2xl rounded-bl-sm border border-stone-200 bg-white px-3.5 py-2.5">
                  Escribiendo...
                </span>
              </div>
            )}

            {error && (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {error}
              </p>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            className="flex items-end gap-2 border-t border-stone-200 bg-white p-3"
            onSubmit={(event) => {
              event.preventDefault();
              void handleSend();
            }}
          >
            <textarea
              rows={1}
              maxLength={2000}
              value={messageInput}
              onChange={(event) => setMessageInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Escribe tu pregunta..."
              aria-label="Escribe tu pregunta"
              className="max-h-28 min-h-10 flex-1 resize-y rounded-xl border border-stone-300 px-3 py-2.5 text-sm text-stone-800 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
            />
            <button
              type="submit"
              disabled={!messageInput.trim() || isSending}
              aria-label="Enviar mensaje"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#005F3C] text-white transition-colors hover:bg-[#004D31] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-label={isOpen ? 'Cerrar asistente de cacao' : 'Abrir asistente de cacao'}
        aria-expanded={isOpen}
        className="fixed bottom-5 right-5 z-[60] grid h-14 w-14 place-items-center rounded-full bg-[#005F3C] text-white shadow-xl transition-all hover:scale-105 hover:bg-[#004D31] focus-visible:outline focus-visible:outline-4 focus-visible:outline-emerald-300"
      >
        {isOpen ? <X className="h-6 w-6" aria-hidden="true" /> : <MessageCircle className="h-6 w-6" aria-hidden="true" />}
      </button>
    </>
  );
}
