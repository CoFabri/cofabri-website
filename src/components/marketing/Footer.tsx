import React from 'react';
import Link from 'next/link';
import { Handshake } from 'lucide-react'; // No Heroicons equivalent for a handshake glyph — kept as the one exception.
import {
  Squares2X2Icon, BriefcaseIcon, ArrowTrendingUpIcon, SparklesIcon, BookOpenIcon, DocumentTextIcon, LifebuoyIcon, CodeBracketIcon,
} from '@heroicons/react/24/outline';
import CofabriLogo from './CofabriLogo';

const navigation = [
  { name: 'Developers', href: '/developers', icon: CodeBracketIcon, featured: true },
  { name: 'Apps', href: '/apps', icon: Squares2X2Icon },
  { name: 'Services', href: '/services', icon: BriefcaseIcon },
  { name: 'Co-Build', href: '/co-build', icon: Handshake },
  { name: 'Roadmap', href: '/roadmaps', icon: ArrowTrendingUpIcon },
  { name: 'Changelog', href: '/changelog', icon: SparklesIcon },
  { name: 'Knowledge Base', href: '/knowledge-base', icon: BookOpenIcon },
  { name: 'Legal', href: '/legal', icon: DocumentTextIcon },
  { name: 'Security', href: '/security', icon: DocumentTextIcon },
  { name: 'Support', href: '/support', icon: LifebuoyIcon },
];

const Footer = () => {
  return (
    <footer className="bg-[#232E36] text-white dark:bg-[#0E1317]">
      <div className="max-w-[1200px] mx-auto px-6 sm:px-10 py-16 md:py-[88px] flex flex-col md:flex-row items-center md:items-center justify-between gap-8 md:gap-16 text-center md:text-left">
        <div>
          <h2 className="m-0 text-3xl md:text-[40px] font-semibold leading-[1.1] tracking-[-0.03em]">
            Start with one app.
          </h2>
          <p className="mt-3.5 text-lg text-[#B4BEC6]">
            Apps start in minutes. Need hands-on help?{' '}
            <Link href="/contact?topic=sales" className="font-medium text-white underline underline-offset-4 hover:no-underline">
              Talk to us.
            </Link>
          </p>
        </div>
        <div className="flex gap-3 flex-shrink-0">
          <Link
            href="/apps"
            className="rounded-[9px] bg-white px-[26px] py-3.5 text-[16px] font-semibold text-[#232E36] transition-transform duration-200 hover:-translate-y-px"
          >
            Explore Apps
          </Link>
          <Link
            href="/contact"
            className="rounded-[9px] border border-[#3D4A55] px-[26px] py-3.5 text-[16px] font-semibold text-white transition-colors duration-200 hover:border-[#8494A0]"
          >
            Contact Us
          </Link>
        </div>
      </div>

      <div className="border-t border-[#35424C]">
        <div className="max-w-[1200px] mx-auto px-6 sm:px-10 py-9 flex flex-col lg:flex-row duo:flex-col duo:items-start items-center justify-between gap-6">
          <CofabriLogo variant="mark" tone="dark" height={40} href="/" />

          <ul className="grid grid-cols-2 justify-items-center gap-x-8 gap-y-2 sm:grid-cols-[repeat(5,auto)] sm:justify-items-start duo:max-w-[500px] text-sm">
            {navigation.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.name}>
                  <Link
                    href={item.href}
                    className={`flex items-center gap-1.5 whitespace-nowrap py-1.5 transition-colors duration-200 ${
                      item.featured ? 'text-white' : 'text-[#B4BEC6] hover:text-white'
                    }`}
                  >
                    {item.featured ? <Icon className="size-3.5" aria-hidden="true" /> : null}
                    {item.name}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="flex-shrink-0 text-xs text-[#9BA7B0]">
            &copy; {new Date().getFullYear()} CoFabri. All rights reserved.
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
