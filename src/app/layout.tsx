import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { cookies } from "next/headers";
import { Sidebar } from "@/components/sidebar";
import { parseThemePref, THEME_COOKIE } from "@/lib/theme";
import { ToastProvider } from "@/components/ui/toast";
import { getProfile } from "@/server/services/profile";
import "./globals.css";

// Every page reads live local data, so nothing is prerendered or cached.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "ForgeOps", template: "%s · ForgeOps" },
  description: "A personal DevOps career operating system: learning, labs, projects, interview practice and job tracking in one local app.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // "system" leaves data-theme off, so the colours follow the computer's light or dark setting.
  const theme = parseThemePref((await cookies()).get(THEME_COOKIE)?.value);
  const profile = getProfile();
  return (
    <html lang="en" data-theme={theme === "system" ? undefined : theme} className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <ToastProvider>
          <div className="md:flex">
            <Sidebar theme={theme} userName={profile.name} />
            <main className="min-w-0 flex-1">
              <div className="mx-auto max-w-[1360px] px-4 py-5 md:px-8 md:py-7">{children}</div>
            </main>
          </div>
        </ToastProvider>
      </body>
    </html>
  );
}
