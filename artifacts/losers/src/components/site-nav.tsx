import React, { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { Copy, CheckCircle2, Menu, X, ChevronDown } from "lucide-react";
import { FaTwitter, FaTelegramPlane } from "react-icons/fa";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useToast } from "@/hooks/use-toast";
import logoImg from "@/assets/logo.png";

const CONTRACT_ADDRESS = "0x68f80416af610aa46d92b31f71B61671548a7777";
const CONTRACT_ADDRESS_SHORT = `${CONTRACT_ADDRESS.slice(0, 6)}...${CONTRACT_ADDRESS.slice(-4)}`;

const primaryLinks = [
  { name: "Stake", href: "/stake" },
  { name: "Locker", href: "/locker" },
  { name: "Directory", href: "/locks" },
  { name: "Leaderboard", href: "/leaderboard" },
  { name: "Docs", href: "/docs" },
];

const moreLinks = [
  { name: "Tokenomics", href: "/#tokenomics" },
  { name: "Roadmap", href: "/#roadmap" },
  { name: "Lore", href: "/lore" },
];

export function SiteNav() {
  const [location] = useLocation();
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(CONTRACT_ADDRESS);
    setCopied(true);
    toast({
      title: "Address Copied",
      description: "Contract address copied to clipboard.",
    });
    setTimeout(() => setCopied(false), 2000);
  };

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const linkClass = (href: string) =>
    `text-sm font-semibold tracking-wide transition-colors ${
      location === href
        ? "text-primary"
        : "text-muted-foreground hover:text-foreground"
    }`;

  return (
    <nav className="fixed top-0 w-full z-50 bg-background/80 backdrop-blur-md border-b border-border/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <Link href="/" className="flex items-center gap-3 group shrink-0">
            <img
              src={logoImg}
              alt="$LOSERS logo"
              className="w-8 h-8 transition-transform group-hover:scale-105"
            />
            <span className="text-xl font-black uppercase tracking-tight text-white">
              $LOSERS
            </span>
          </Link>

          {/* Desktop Nav Links */}
          <div className="hidden md:flex items-center gap-5 lg:gap-6">
            {primaryLinks.map((link) =>
              link.href.startsWith("/#") ? (
                <a
                  key={link.name}
                  href={link.href}
                  className={linkClass(link.href)}
                >
                  {link.name}
                </a>
              ) : (
                <Link
                  key={link.name}
                  href={link.href}
                  className={linkClass(link.href)}
                >
                  {link.name}
                </Link>
              ),
            )}

            {/* More dropdown */}
            <div ref={moreRef} className="relative">
              <button
                onClick={() => setMoreOpen((o) => !o)}
                className="flex items-center gap-1 text-sm font-semibold tracking-wide text-muted-foreground hover:text-foreground transition-colors"
              >
                More
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${moreOpen ? "rotate-180" : ""}`}
                />
              </button>
              {moreOpen && (
                <div className="absolute top-full right-0 mt-2 w-40 bg-card border border-border rounded-lg shadow-xl py-1 z-50">
                  {moreLinks.map((link) =>
                    link.href.startsWith("/#") ? (
                      <a
                        key={link.name}
                        href={link.href}
                        onClick={() => setMoreOpen(false)}
                        className="block px-4 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      >
                        {link.name}
                      </a>
                    ) : (
                      <Link
                        key={link.name}
                        href={link.href}
                        onClick={() => setMoreOpen(false)}
                        className="block px-4 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      >
                        {link.name}
                      </Link>
                    ),
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right actions */}
          <div className="hidden md:flex items-center gap-3">
            <button
              onClick={copyToClipboard}
              className="flex items-center gap-2 bg-muted text-muted-foreground font-mono font-medium px-3 py-1.5 rounded-full border border-border hover:bg-muted/80 hover:text-foreground transition-all text-xs"
            >
              {copied ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-secondary" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {CONTRACT_ADDRESS_SHORT}
            </button>
            <a
              href="https://x.com/whataloser__"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Follow on X"
              className="w-8 h-8 flex items-center justify-center rounded-full bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <FaTwitter className="w-3.5 h-3.5" />
            </a>
            <a
              href="https://t.me/+b7t2-IGR8oxjMjFh"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Join on Telegram"
              className="w-8 h-8 flex items-center justify-center rounded-full bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <FaTelegramPlane className="w-3.5 h-3.5" />
            </a>
            <ConnectButton
              accountStatus={{ smallScreen: "avatar", largeScreen: "address" }}
              chainStatus="icon"
              showBalance={false}
            />
          </div>

          {/* Mobile menu button */}
          <div className="md:hidden flex items-center">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="text-foreground p-2"
            >
              {mobileMenuOpen ? (
                <X className="w-6 h-6" />
              ) : (
                <Menu className="w-6 h-6" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-background border-b border-border/50 px-4 pt-2 pb-6 space-y-4">
          <div className="flex flex-col space-y-3">
            {[...primaryLinks, ...moreLinks].map((link) =>
              link.href.startsWith("/#") ? (
                <a
                  key={link.name}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-base font-semibold text-muted-foreground hover:text-foreground py-2"
                >
                  {link.name}
                </a>
              ) : (
                <Link
                  key={link.name}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-base font-semibold text-muted-foreground hover:text-foreground py-2"
                >
                  {link.name}
                </Link>
              ),
            )}
          </div>
          <div className="pt-4 border-t border-border/50 flex flex-col gap-3">
            <button
              onClick={copyToClipboard}
              className="flex items-center justify-center gap-2 bg-muted text-muted-foreground font-mono font-medium px-4 py-2.5 rounded-lg border border-border"
            >
              {copied ? (
                <CheckCircle2 className="w-4 h-4 text-secondary" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              {CONTRACT_ADDRESS_SHORT}
            </button>
            <a
              href="https://x.com/whataloser__"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 bg-card border border-border text-muted-foreground px-4 py-2.5 rounded-lg"
            >
              <FaTwitter className="w-4 h-4" />
              <span className="font-medium">Follow on X</span>
            </a>
            <a
              href="https://t.me/+b7t2-IGR8oxjMjFh"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 bg-card border border-border text-muted-foreground px-4 py-2.5 rounded-lg"
            >
              <FaTelegramPlane className="w-4 h-4" />
              <span className="font-medium">Join Telegram</span>
            </a>
          </div>
        </div>
      )}
    </nav>
  );
}
