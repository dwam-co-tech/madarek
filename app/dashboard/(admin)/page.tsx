'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BellRing, BookOpen, Database, Eye, FileText, FolderOpen, Mail, MessageSquare, UserRoundPen, Users, UsersRound, CalendarDays } from 'lucide-react';
import styles from './dashboard-home.module.css';
import { getHomeStats } from '@/app/lib/home.service';
import type { HomeStatsResponse } from '@/app/lib/home.model';
import CountryAnalyticsSection from '@/app/components/analytics/CountryAnalyticsSection';
import DailyVisitsSection from '@/app/components/analytics/DailyVisitsSection';

const number = (value: number) => value.toLocaleString('en-US');

export default function DashboardHome() {
  const [stats, setStats] = useState<HomeStatsResponse | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    getHomeStats()
      .then((result) => { setStats(result); setFailed(false); })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, 60_000);
    return () => clearInterval(interval);
  }, [load]);

  const cards = [
    { title: 'زوار اليوم', icon: Users, value: stats?.visitors_today, hint: 'كل جهاز يُحسب مرة واحدة' },
    { title: 'زوار آخر 30 يومًا', icon: CalendarDays, value: stats?.visitors_30_days, hint: 'أجهزة مختلفة' },
    { title: 'قراءات المقالات', icon: Eye, value: stats?.total_views, hint: 'مرات فتح المقالات المنشورة' },
    { title: 'الأعداد المنشورة', icon: BookOpen, value: stats?.issues_count, hint: stats ? `وغير المنشورة: ${number(stats.issues_unpublished_count)}` : '' },
    { title: 'المقالات المنشورة', icon: FileText, value: stats?.articles_count, hint: stats ? `وغير المنشورة: ${number(stats.articles_unpublished_count)}` : '' },
    { title: 'المؤلفون', icon: UserRoundPen, value: stats?.authors_count, hint: 'لهم مقالات مسجلة' },
    { title: 'ملفات الأعداد', icon: FolderOpen, value: stats?.dossiers_count, hint: '' },
    { title: 'التعليقات', icon: MessageSquare, value: stats?.comments_count, hint: stats ? `بانتظار المراجعة: ${number(stats.comments_pending_count)}` : '' },
    { title: 'مشتركو النشرة البريدية', icon: Mail, value: stats?.subscribers_count, hint: 'المشتركون حاليًا' },
    { title: 'أجهزة تستقبل الإشعارات', icon: BellRing, value: stats?.devices_count, hint: 'أجهزة التطبيق المسجلة' },
  ];

  return (
    <div dir="rtl">
      <section className={styles.welcomeSection}>
        <div className={styles.welcomeCard}>
          <div className={styles.welcomeTitle}>مرحباً بك في لوحة التحكم</div>
          <div className={styles.welcomeSubtitle}>إدارة المحتوى ومتابعة الإحصائيات بسهولة</div>
        </div>
      </section>

      {failed && (
        <p className={styles.statsError} role="alert">
          تعذر تحديث الإحصائيات. <button type="button" onClick={load}>إعادة المحاولة</button>
        </p>
      )}

      <div className={styles.dashboardGrid}>
        {cards.map(({ title, icon: Icon, value, hint }) => (
          <div key={title} className={styles.statCard}>
            <div className={styles.statHeader}>
              <span className={styles.statTitle}>{title}</span>
              <div className={`${styles.statIcon} ${styles.brown}`}><Icon size={20} /></div>
            </div>
            <div className={styles.statValue}>{value == null ? '—' : number(value)}</div>
            <div className={styles.statHint}>{hint}</div>
          </div>
        ))}
      </div>

      {stats && stats.top_articles.length > 0 && (
        <section className={styles.topArticles}>
          <h2>المقالات الأكثر قراءة</h2>
          <ol>
            {stats.top_articles.map((article) => (
              <li key={article.id}>
                <Link href={`/md-dash/articles/manage?id=${article.id}`}>{article.title}</Link>
                <span>{number(article.views)} قراءة</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className={styles.quickActions}>
        <Link href="/md-dash/issues" className={styles.actionBtn}><FileText size={18} /><span>إدارة الأعداد</span></Link>
        <Link href="/md-dash/dossiers" className={styles.actionBtn}><FolderOpen size={18} /><span>ملفات الأعداد</span></Link>
        <Link href="/md-dash/admins" className={styles.actionBtn}><UsersRound size={18} /><span>إدارة المشرفين</span></Link>
        <Link href="/md-dash/backup" className={styles.actionBtn}><Database size={18} /><span>النسخ الاحتياطي</span></Link>
      </div>

      {stats && (
        <p className={styles.statsNote}>
          الزوار أدناه أشخاص فعليون: لا تُحسب طلبات السيرفر ولا لوحة التحكم ولا برامج الزحف. زيارات الموقع تُسجَّل منذ {new Date(stats.web_tracking_since).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' })}، وما قبلها يشمل التطبيق والطلبات المباشرة فقط.
        </p>
      )}
      <CountryAnalyticsSection />
      <DailyVisitsSection />
    </div>
  );
}
