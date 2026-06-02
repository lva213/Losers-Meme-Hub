import React, { useState } from "react";
import { Link, useLocation } from "wouter";
import { Copy, CheckCircle2, Menu, X } from "lucide-react";
import { FaTwitter, FaTelegramPlane } from "react-icons/fa";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useToast } from "@/hooks/use-toast";
import logoImg from "@/assets/logo.png";

const CONTRACT_ADDRESS = "0x68f80416af610aa46d92b31f71B61671548a7777";
const CONTRACT_ADDRESS_SHORT = `${CONTRACT_ADDRESS.slice(0, 6)}...${CONTRACT_ADDRESS.slice(-4)}`;

export function SiteNav() {
  const [location] = useLocation();
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(CONTRACT_ADDRESS);
    setCopied(true);
    toast({
      title: "Address Copied",
      description: "Contract address copied to clipboard.",
    });
    setTimeout(() => setCopied(false), 2000);
  };

  const navLinks = [
    { name: "Home", href: "/" },
    { name: "Stake", href: "/stake" },
    { name: "Locker", href: "/locker" },
    { name: "Directory", href: "/locks" },
    { name: "Leaderboard", href: "/leaderboard" },
    { name: "Tokenomics", href: "/#tokenomics" },
    { name: "Roadmap", href: "/#roadmap" },
    { name: "Docs", href: "/docs" },
    { name: "Lore", href: "/lore" },
  ];

  return (
    <nav className="fixed top-0 w-full z-50 bg-background/80 backdrop-blur-md border-b border-border/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16 md:h-20">
          <Link href="/" className="flex items-center gap-3 group">
            <img
              src={logoImg}
              alt="$LOSERS logo"
              className="w-8 h-8 md:w-10 md:h-10 transition-transform group-hover:scale-105"
            />
            <span className="text-xl md:text-2xl font-black uppercase tracking-tight text-white">
              $LOSERS
            </span>
          </Link>

          {/* Desktop Nav Links */}
          <div className="hidden md:flex items-center gap-4 lg:gap-6">
            {navLinks.map((link) => {
              const isActive =
                location === link.href ||
                (location === "/" && link.href === "/");
              return link.href.startsWith("/#") ? (
                <a
                  key={link.name}
                  href={link.href}
                  className={`text-sm font-semibold tracking-wide transition-colors ${
                    isActive
                      ? "text-primary"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {link.name}
                </a>
              ) : (
                <Link
                  key={link.name}
                  href={link.href}
                  className={`text-sm font-semibold tracking-wide transition-colors ${
                    isActive
                      ? "text-primary"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {link.name}
                </Link>
              );
            })}
          </div>

          {/* Right actions */}
          <div className="hidden md:flex items-center gap-4">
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
              className="w-9 h-9 flex items-center justify-center rounded-full bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <FaTwitter className="w-4 h-4" />
            </a>
            <a
              href="https://t.me/+b7t2-IGR8oxjMjFh"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Join on Telegram"
              className="w-9 h-9 flex items-center justify-center rounded-full bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <FaTelegramPlane className="w-4 h-4" />
            </a>
            <ConnectButton
              accountStatus={{ smallScreen: "avatar", largeScreen: "address" }}
              chainStatus="icon"
              showBalance={false}
            />
          </div>

          {/* Mobile menu button */}
          <div className="md:hidden flex items-center gap-4">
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
            {navLinks.map((link) =>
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
