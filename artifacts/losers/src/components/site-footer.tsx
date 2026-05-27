import React from "react";
import { FaTwitter, FaTelegramPlane } from "react-icons/fa";
import { ExternalLink } from "lucide-react";
import { Link } from "wouter";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/50 bg-background/50 pt-16 pb-8 px-4 relative z-20">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center md:items-start gap-8">
        <div className="text-center md:text-left flex flex-col items-center md:items-start">
          <Link href="/" className="text-3xl font-black uppercase tracking-tight text-white mb-3 inline-block">
            $LOSERS
          </Link>
          <p className="font-mono text-muted-foreground text-sm max-w-xs">
            The official token of buying the top and selling the bottom. Built on Monad.
          </p>
        </div>

        <div className="flex gap-4">
          <a
            href="https://x.com/whataloser__"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Follow $LOSERS on X"
            className="w-12 h-12 rounded-full bg-card border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
          >
            <FaTwitter className="w-5 h-5" />
          </a>
          <a
            href="#"
            className="w-12 h-12 rounded-full bg-card border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
          >
            <FaTelegramPlane className="w-5 h-5" />
          </a>
          <a
            href="#"
            className="w-12 h-12 rounded-full bg-card border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-all"
          >
            <ExternalLink className="w-5 h-5" />
          </a>
        </div>
      </div>
      
      <div className="max-w-7xl mx-auto mt-16 pt-8 border-t border-border/30 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="font-mono text-xs text-muted-foreground">
          © {new Date().getFullYear()} $LOSERS. RIP portfolio.
        </div>
        <div className="font-mono text-xs text-muted-foreground/60">
          Not financial advice. Seriously.
        </div>
      </div>
    </footer>
  );
}
