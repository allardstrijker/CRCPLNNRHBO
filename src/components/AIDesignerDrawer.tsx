import React, { useState } from "react";
import { useCurriculum } from "../context/CurriculumContext";
import { consultDesignerWithAI } from "../services/geminiService";
import {
  Sparkles,
  Send,
  X,
  Bot,
  User,
} from "lucide-react";

interface ChatMessage {
  id: string;
  sender: "user" | "ai";
  text: string;
  timestamp: string;
}

const QUICK_PROMPTS = [
  "Beoordeel de Constructive Alignment van het huidige curriculum",
  "Adviseer over de 30 EC interdisciplinaire cursus in Jaar 3",
  "Hoe toets ik het Miller-niveau 'Shows How' in de 5 EC ontwikkelingscursus?",
  "Controleer of alle kerntaken (1-4) evenwichtig verdeeld zijn",
  "Geef didactische tips voor de 140 uur studiebelasting over 10 weken",
];

export const AIDesignerDrawer: React.FC = () => {
  const {
    isAIDrawerOpen,
    setIsAIDrawerOpen,
    dossier,
    stats,
  } = useCurriculum();

  const targetTotalEC = dossier.kwaliteitskader?.totaalEC || 240;

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      sender: "ai",
      text: `Welkom! Ik ben uw **HBO Onderwijskundig Ontwerper**. Ik bewaak de toepassing van het **Miller-raamwerk** (Knows, Knows How, Shows How, Does) en het **Landelijk Opleidingsprofiel**.

U kunt mij om advies vragen over:
- Beroepsprofielen en 1-4 kerntaken (met 2-8 deeltaken per kerntaak) en BOKSA-koppeling
- De curriculumstructuur (${targetTotalEC} EC, max 60 EC/jaar, 3 niveaus)
- De 30 EC interdisciplinaire cursus in Jaar 3
- De 10-weken opzet (140 SBU) van uw 5 EC ontwikkelingscursussen
- Constructive alignment, formatieve feedback en toetscriteria`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);

  const [inputQuery, setInputQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  if (!isAIDrawerOpen) return null;

  const handleSendMessage = async (queryToSend?: string) => {
    const text = queryToSend || inputQuery;
    if (!text.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: "user",
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputQuery("");
    setIsLoading(true);

    try {
      const answer = await consultDesignerWithAI(
        text,
        {
          titel: dossier.beroepsprofiel.titel,
          kerntaken: dossier.beroepsprofiel.kerntaken,
          totalEC: stats.totalEC,
          jaar3Interdisciplinair: stats.has30ECInterdisciplinaryInYear3,
        },
        null,
        "advice"
      );

      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: "ai",
        text: answer,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      console.error(err);
      const errMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        sender: "ai",
        text: "Mijn excuses, er is een fout opgetreden bij het raadplegen van de onderwijskundig ontwerper.",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 w-full sm:w-[460px] bg-white border-l border-[#E9B6AE] shadow-2xl z-40 flex flex-col">
      {/* Drawer Header */}
      <div className="p-4 border-b border-[#E9B6AE] flex items-center justify-between bg-[#FAF4F0]">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#D91E0F] flex items-center justify-center text-white">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#1C1917]">HBO Onderwijskundig Ontwerper</h3>
            <span className="text-[11px] text-[#8A2A1C] font-semibold">
              Miller-Raamwerk & Landelijk Profiel
            </span>
          </div>
        </div>

        <button
          onClick={() => setIsAIDrawerOpen(false)}
          className="text-[#57534E] hover:text-[#1C1917] p-1 rounded-lg hover:bg-[#F3E7E2] transition"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-white">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex items-start space-x-2.5 ${
              msg.sender === "user" ? "flex-row-reverse space-x-reverse" : ""
            }`}
          >
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                msg.sender === "user"
                  ? "bg-[#D91E0F] text-white"
                  : "bg-[#F3E7E2] text-[#8A2A1C] border border-[#E9B6AE]"
              }`}
            >
              {msg.sender === "user" ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
            </div>

            <div
              className={`rounded-xl p-3 text-xs leading-relaxed max-w-[85%] whitespace-pre-wrap shadow-2xs ${
                msg.sender === "user"
                  ? "bg-[#D91E0F] text-white"
                  : "bg-[#FAF4F0] border border-[#E9B6AE] text-[#1C1917]"
              }`}
            >
              {msg.text}
              <div
                className={`text-[9px] mt-1 text-right ${
                  msg.sender === "user" ? "text-white/80" : "text-[#57534E]"
                }`}
              >
                {msg.timestamp}
              </div>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex items-center space-x-2 text-[#8A2A1C] text-xs bg-[#FAF4F0] p-3 rounded-xl border border-[#E9B6AE]">
            <Sparkles className="w-4 h-4 text-[#D91E0F] animate-spin" />
            <span>Onderwijskundig advies formuleren...</span>
          </div>
        )}
      </div>

      {/* Quick Prompts */}
      <div className="px-4 py-2 bg-[#FAF4F0] border-t border-[#E9B6AE] overflow-x-auto">
        <div className="flex space-x-1.5 pb-1">
          {QUICK_PROMPTS.map((prompt, idx) => (
            <button
              key={idx}
              onClick={() => handleSendMessage(prompt)}
              className="text-[10px] whitespace-nowrap px-2.5 py-1 rounded-full bg-white hover:bg-[#F3D1CC] text-[#8A2A1C] border border-[#E9B6AE] transition shrink-0 font-medium"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Message Input Form */}
      <div className="p-3 border-t border-[#E9B6AE] bg-[#FAF4F0]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="flex items-center space-x-2"
        >
          <input
            type="text"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            placeholder="Stel een vraag aan de onderwijskundig ontwerper..."
            className="flex-1 bg-white border border-[#E9B6AE] rounded-lg px-3 py-2 text-xs text-[#1C1917] focus:outline-none focus:border-[#D91E0F]"
          />

          <button
            type="submit"
            disabled={!inputQuery.trim() || isLoading}
            className="p-2 bg-[#D91E0F] hover:bg-[#B91A10] disabled:opacity-50 text-white rounded-lg transition shadow-xs"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
