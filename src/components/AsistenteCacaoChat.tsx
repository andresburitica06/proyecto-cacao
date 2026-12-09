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
          className="fixed inset-x-3 bottom-18 sm:inset-x-auto sm:bottom-22 sm:right-5 z-[60] flex h-[min(640px,calc(100dvh-6rem))] sm:w-[min(400px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-2xl border border-[#E5D7C3] bg-[#FCF8F2] shadow-2xl animate-scaleUp"
        >
          <header className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#1D3C25] to-[#244530] border-b border-[#D4AF6A]/45 px-4 py-3 text-[#FAF3E6]">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#D4AF6A]/20 border border-[#D4AF6A]/40 text-[#F2D194]">
                <Leaf className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-serif font-bold leading-tight text-base text-white">Asistente de Cacao</h2>
                <p className="truncate text-xs text-[#D7E6DB]">
                  {selectedFarm ? `Datos de ${selectedFarm.nombre}` : 'Consejos para tu cultivo'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded-lg p-1.5 text-[#FAF3E6]/85 transition-colors hover:bg-white/15 cursor-pointer"
              aria-label="Cerrar asistente"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </header>

          {fincas.length > 1 && (
            <label className="border-b border-[#EDE2D0] bg-[#FAF6F0] px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-[#7A614A]">
              Finca para consultar
              <select
                value={selectedFarmId}
                onChange={(event) => handleFarmChange(event.target.value)}
                disabled={isSending}
                className="mt-1 block w-full rounded-xl border border-[#DFD2BE] bg-white px-3 py-2 text-sm font-semibold normal-case tracking-normal text-[#241208] outline-none focus:border-[#224A2C] focus:ring-2 focus:ring-[#224A2C]/15"
              >
                {fincas.map((finca) => (
                  <option key={finca.id} value={finca.id}>{finca.nombre}</option>
                ))}
              </select>
            </label>
          )}

          <div className="flex-1 space-y-3 overflow-y-auto bg-[#FBF7F0] p-4" aria-live="polite">
            {messages.length === 0 ? (
              <div className="rounded-xl border border-[#E6DAC8] bg-white p-3.5 text-sm leading-relaxed text-[#4D3624] shadow-2xs">
                <div className="mb-1 flex items-center gap-2 font-bold text-[#224A2C]">
                  <Sparkles className="h-4 w-4 text-[#C88424]" aria-hidden="true" />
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
                      className="rounded-full border border-[#CFE3D4] bg-[#EEF6F0] px-3 py-1.5 text-left text-xs font-bold text-[#1F5E3B] transition-colors hover:bg-[#DCECE1] disabled:opacity-50 cursor-pointer"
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
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#E4F1E7] text-[#224A2C] border border-[#CFE3D4]">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </span>
                )}
                <p className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  message.role === 'user'
                    ? 'rounded-br-sm bg-[#224A2C] text-white'
                    : 'rounded-bl-sm border border-[#E6DAC8] bg-white text-[#241208]'
                }`}>
                  {message.texto}
                </p>
              </div>
            ))}

            {isSending && (
              <div className="flex items-center gap-2 text-sm text-[#6A523D]" role="status">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-[#E4F1E7] text-[#224A2C] border border-[#CFE3D4]">
                  <Bot className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="rounded-2xl rounded-bl-sm border border-[#E6DAC8] bg-white px-3.5 py-2.5">
                  Escribiendo...
                </span>
              </div>
            )}

            {error && (
              <p role="alert" className="rounded-xl border border-[#E7B5B0] bg-[#FDF2F1] px-3 py-2 text-xs font-bold text-[#8A2922]">
                {error}
              </p>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            className="flex items-end gap-2 border-t border-[#EDE2D0] bg-white p-3"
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
              className="max-h-28 min-h-10 flex-1 resize-y rounded-xl border border-[#DFD2BE] bg-[#FCF8F2] px-3 py-2.5 text-sm text-[#241208] outline-none focus:border-[#224A2C] focus:bg-white focus:ring-2 focus:ring-[#224A2C]/15"
            />
            <button
              type="submit"
              disabled={!messageInput.trim() || isSending}
              aria-label="Enviar mensaje"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#224A2C] text-white transition-colors hover:bg-[#295A36] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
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
        className="fixed bottom-3.5 right-3.5 sm:bottom-4 sm:right-4 z-[60] inline-flex items-center gap-1.5 rounded-full bg-[#244530] hover:bg-[#2C553B] border border-[#D4AF6A]/65 px-3.5 py-2 text-xs sm:text-[13px] font-bold text-[#FAF3E6] shadow-[0_8px_22px_-6px_rgba(12,24,16,0.75)] transition-all hover:scale-[1.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EAB964] cursor-pointer"
      >
        {isOpen ? (
          <>
            <X className="h-4 w-4 text-[#F2D194]" aria-hidden="true" />
            <span>Cerrar</span>
          </>
        ) : (
          <>
            <MessageCircle className="h-4 w-4 text-[#A7D9B3]" aria-hidden="true" />
            <span>Asistente</span>
          </>
        )}
      </button>
    </>
  );
}
