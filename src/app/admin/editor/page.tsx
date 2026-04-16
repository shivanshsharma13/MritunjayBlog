'use client';

import { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
    ArrowLeft,
    Eye,
    EyeOff,
    Save,
    Loader2,
    Check,
    X,
    Send,
    Upload,
    ExternalLink,
    SplitSquareHorizontal,
} from 'lucide-react';
import DotPattern from '@/components/DotPattern';
import {
    getPostById,
    createPost,
    updatePost,
    generateSlug,
    calculateReadingTime,
} from '@/lib/blog';
import { getSupabaseClient, isSupabaseClientConfigured } from '@/lib/supabase/client';

// ─── Supabase image upload ─────────────────────────────────────────────────────
async function uploadImageToStorage(file: File): Promise<string> {
    const supabase = getSupabaseClient();
    const ext = file.name.split('.').pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabase.storage
        .from('blog-images')
        .upload(fileName, file, { contentType: file.type, upsert: false });
    if (error) throw error;
    const { data } = supabase.storage.from('blog-images').getPublicUrl(fileName);
    return data.publicUrl;
}

// ─── Types ─────────────────────────────────────────────────────────────────────
interface EditorFormData {
    title: string;
    content: string;   // HTML from Quill
    excerpt: string;
    category: string;
    tags: string;
    published: boolean;
    featured: boolean;
    coverImage: string;
}

const emptyForm: EditorFormData = {
    title: '',
    content: '',
    excerpt: '',
    category: '',
    tags: '',
    published: false,
    featured: false,
    coverImage: '',
};

type ViewMode = 'edit' | 'split' | 'preview';

// ─── Loaders ───────────────────────────────────────────────────────────────────
function Spinner() {
    return <Loader2 className="w-8 h-8 animate-spin text-[hsl(var(--primary))]" />;
}

export default function EditorPage() {
    return (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Spinner /></div>}>
            <EditorContent />
        </Suspense>
    );
}

// ─── Cover image picker ────────────────────────────────────────────────────────
function CoverImagePicker({ value, onChange }: { value: string; onChange: (url: string) => void }) {
    const [showUrlInput, setShowUrlInput] = useState(false);
    const [inputUrl, setInputUrl] = useState('');
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');
    const fileRef = useRef<HTMLInputElement>(null);

    const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploading(true);
        setError('');
        try {
            let url: string;
            try {
                url = await uploadImageToStorage(file);
            } catch {
                // Fall back to base64 so cover image always works
                url = await new Promise<string>(resolve => {
                    const reader = new FileReader();
                    reader.onload = ev => resolve(ev.target?.result as string);
                    reader.readAsDataURL(file);
                });
            }
            onChange(url);
        } catch (err: any) {
            setError(err.message || 'Failed to load image.');
        } finally {
            setUploading(false);
        }
    };

    if (value) {
        return (
            <div className="relative group mb-6 rounded-xl overflow-hidden">
                <img src={value} alt="Cover" className="w-full h-52 object-cover" />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                    <button onClick={() => fileRef.current?.click()}
                        className="px-3 py-1.5 bg-white text-gray-900 rounded-lg text-sm font-medium flex items-center gap-1.5 hover:bg-gray-100">
                        <Upload className="w-3.5 h-3.5" /> Change
                    </button>
                    <button onClick={() => onChange('')}
                        className="px-3 py-1.5 bg-white text-red-600 rounded-lg text-sm font-medium flex items-center gap-1.5 hover:bg-gray-100">
                        <X className="w-3.5 h-3.5" /> Remove
                    </button>
                </div>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
            </div>
        );
    }

    return (
        <div className="border-2 border-dashed border-[hsl(var(--border))] rounded-xl mb-6">
            {!showUrlInput ? (
                <div className="flex flex-wrap items-center gap-2 px-4 py-3">
                    <span className="text-xs text-[hsl(var(--muted-foreground))] font-medium uppercase tracking-wide">Cover image</span>
                    <div className="flex items-center gap-2 ml-auto">
                        <button onClick={() => fileRef.current?.click()} disabled={uploading}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-[hsl(var(--muted))]/30 hover:bg-[hsl(var(--muted))]/60 rounded-lg text-sm font-medium transition-colors">
                            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                            Upload
                        </button>
                        <button onClick={() => setShowUrlInput(true)}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-[hsl(var(--muted))]/30 hover:bg-[hsl(var(--muted))]/60 rounded-lg text-sm font-medium transition-colors">
                            <ExternalLink className="w-3.5 h-3.5" /> URL
                        </button>
                    </div>
                    <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
                </div>
            ) : (
                <div className="flex items-center gap-2 px-4 py-3">
                    <input autoFocus type="url" value={inputUrl} onChange={e => setInputUrl(e.target.value)}
                        placeholder="https://example.com/cover.jpg"
                        className="flex-1 px-3 py-1.5 text-sm bg-[hsl(var(--input))] border border-[hsl(var(--border))] rounded-lg focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring))]"
                        onKeyDown={e => {
                            if (e.key === 'Enter' && inputUrl.trim()) { onChange(inputUrl.trim()); setShowUrlInput(false); }
                            if (e.key === 'Escape') setShowUrlInput(false);
                        }} />
                    <button onClick={() => { if (inputUrl.trim()) { onChange(inputUrl.trim()); setShowUrlInput(false); } }}
                        className="px-3 py-1.5 bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] rounded-lg text-sm font-medium">Set</button>
                    <button onClick={() => setShowUrlInput(false)} className="p-1.5 rounded-lg hover:bg-[hsl(var(--muted))]/30">
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}
            {error && <p className="px-4 pb-3 text-xs text-red-500">{error}</p>}
        </div>
    );
}

// ─── Quill editor wrapper ──────────────────────────────────────────────────────
interface QuillEditorProps {
    value: string;
    onChange: (html: string) => void;
    placeholder?: string;
}

function QuillEditor({ value, onChange, placeholder }: QuillEditorProps) {
    // Outer wrapper — never touched by Quill
    const wrapperRef = useRef<HTMLDivElement>(null);
    const quillRef = useRef<any>(null);
    const settingRef = useRef(false);
    // Keep latest onChange/value accessible inside async init without re-running effect
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const valueRef = useRef(value);
    valueRef.current = value;

    useEffect(() => {
        if (!wrapperRef.current) return;

        let cancelled = false;

        const init = async () => {
            const Quill = (await import('quill')).default;
            if (cancelled || !wrapperRef.current) return;

            // Create a fresh mount target every time so strict-mode remounts start clean
            const mountDiv = document.createElement('div');
            wrapperRef.current.innerHTML = '';
            wrapperRef.current.appendChild(mountDiv);

            const q = new Quill(mountDiv, {
                theme: 'snow',
                placeholder: placeholder ?? 'Start writing…',
                modules: {
                    toolbar: {
                        container: [
                            [{ header: [1, 2, 3, false] }],
                            ['bold', 'italic', 'underline', 'strike'],
                            [{ color: [] }, { background: [] }],
                            [{ align: [] }],
                            [{ list: 'ordered' }, { list: 'bullet' }, { indent: '-1' }, { indent: '+1' }],
                            ['blockquote', 'code-block'],
                            ['link', 'image'],
                            ['clean'],
                        ],
                        handlers: {
                            image: () => {
                                const input = document.createElement('input');
                                input.type = 'file';
                                input.accept = 'image/*';
                                input.click();
                                input.onchange = async () => {
                                    const file = input.files?.[0];
                                    if (!file) return;
                                    document.body.style.cursor = 'wait';
                                    try {
                                        let url: string;
                                        try {
                                            url = await uploadImageToStorage(file);
                                        } catch {
                                            url = await new Promise<string>(resolve => {
                                                const reader = new FileReader();
                                                reader.onload = e => resolve(e.target?.result as string);
                                                reader.readAsDataURL(file);
                                            });
                                        }
                                        const range = q.getSelection(true);
                                        q.insertEmbed(range.index, 'image', url);
                                        q.setSelection(range.index + 1);
                                    } finally {
                                        document.body.style.cursor = '';
                                    }
                                };
                            },
                        },
                    },
                },
            });

            // Set initial content from the value at mount time
            const initial = valueRef.current;
            if (initial) {
                settingRef.current = true;
                q.root.innerHTML = initial;
                settingRef.current = false;
            }

            q.on('text-change', () => {
                if (settingRef.current) return;
                const html = q.root.innerHTML;
                onChangeRef.current(html === '<p><br></p>' ? '' : html);
            });

            quillRef.current = q;
        };

        init();

        return () => {
            cancelled = true;
            quillRef.current = null;
            // Clear DOM so a remount (React strict mode) starts with a clean slate
            if (wrapperRef.current) wrapperRef.current.innerHTML = '';
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Sync value changes into Quill (e.g. when an existing post finishes loading)
    useEffect(() => {
        const q = quillRef.current;
        if (!q) return;
        const current = q.root.innerHTML;
        const normalised = current === '<p><br></p>' ? '' : current;
        if (value !== normalised) {
            settingRef.current = true;
            q.root.innerHTML = value || '';
            settingRef.current = false;
        }
    }, [value]);

    return <div ref={wrapperRef} className="quill-container" />;
}

// ─── Main editor ───────────────────────────────────────────────────────────────
function EditorContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const editId = searchParams.get('id');

    const [formData, setFormData] = useState<EditorFormData>(emptyForm);
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [viewMode, setViewMode] = useState<ViewMode>('edit');
    const [showPublishModal, setShowPublishModal] = useState(false);
    const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
    const [errorMessage, setErrorMessage] = useState('');

    const update = useCallback(<K extends keyof EditorFormData>(key: K, val: EditorFormData[K]) =>
        setFormData(prev => ({ ...prev, [key]: val })), []);

    // Load post for editing
    useEffect(() => {
        if (!editId) return;
        setIsLoading(true);
        getPostById(editId)
            .then(post => {
                if (post) setFormData({
                    title: post.title,
                    content: post.content,
                    excerpt: post.excerpt,
                    category: post.category,
                    tags: post.tags.join(', '),
                    published: post.published,
                    featured: post.featured,
                    coverImage: post.coverImage || '',
                });
            })
            .catch(() => setErrorMessage('Failed to load post for editing.'))
            .finally(() => setIsLoading(false));
    }, [editId]);

    const handlePublishClick = () => {
        if (!formData.title.trim() || !formData.content.trim()) {
            setErrorMessage('Title and content are required.');
            return;
        }
        setShowPublishModal(true);
    };

    const handleSave = async () => {
        setIsSaving(true);
        setSaveStatus('saving');
        setErrorMessage('');
        try {
            // Strip HTML tags for a plain-text excerpt fallback
            const plainText = formData.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            const postData = {
                title: formData.title,
                slug: generateSlug(formData.title),
                content: formData.content,
                excerpt: formData.excerpt || plainText.slice(0, 160) + '…',
                category: formData.category || 'Uncategorized',
                tags: formData.tags.split(',').map(t => t.trim()).filter(Boolean),
                published: formData.published,
                featured: formData.featured,
                coverImage: formData.coverImage || undefined,
                readingTime: calculateReadingTime(formData.content),
            };
            if (editId) {
                await updatePost(editId, postData);
            } else {
                await createPost(postData);
            }
            setSaveStatus('saved');
            setShowPublishModal(false);
            setTimeout(() => router.push('/admin'), 800);
        } catch (err: any) {
            setSaveStatus('error');
            setErrorMessage(err.message || 'Failed to save post.');
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) return (
        <div className="min-h-screen flex items-center justify-center"><Spinner /></div>
    );

    const wordCount = formData.content.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;

    const PreviewPane = () => (
        <div className="h-full overflow-y-auto bg-[hsl(var(--card))]">
            <div className="max-w-3xl mx-auto px-6 md:px-10 py-10">
                {formData.coverImage && (
                    <img src={formData.coverImage} alt="Cover"
                        className="w-full h-56 object-cover rounded-xl mb-10 shadow-md" />
                )}
                <h1 className="text-3xl md:text-4xl font-heading font-bold mb-4 text-[hsl(var(--foreground))] leading-tight hindi"
                    style={{ fontFamily: "'Noto Serif Devanagari', 'Cormorant Garamond', serif" }}>
                    {formData.title || <span className="opacity-30">Untitled</span>}
                </h1>
                <div className="flex items-center gap-3 mb-8 text-sm text-[hsl(var(--muted-foreground))]">
                    <span>{calculateReadingTime(formData.content)} min read</span>
                    {formData.category && <><span>·</span><span>{formData.category}</span></>}
                </div>
                <div className="prose prose-lg max-w-none hindi"
                    style={{ fontFamily: "'Noto Serif Devanagari', 'Spectral', serif" }}
                    dangerouslySetInnerHTML={{ __html: formData.content || '<p class="opacity-40 italic">Nothing to preview yet.</p>' }}
                />
            </div>
        </div>
    );

    return (
        <main className="min-h-screen bg-[hsl(var(--background))] flex flex-col">
            <DotPattern width={32} height={32} cr={1.2} className="opacity-10 fixed inset-0 pointer-events-none" />

            {/* ── Header ── */}
            <header className="sticky top-0 z-50 backdrop-blur-md bg-[hsl(var(--background))]/95 border-b border-[hsl(var(--border))]">
                <div className="flex items-center justify-between px-4 md:px-6 py-3 gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <Link href="/admin"
                            className="shrink-0 p-2 rounded-lg hover:bg-[hsl(var(--muted))]/30 transition-colors">
                            <ArrowLeft className="w-5 h-5" />
                        </Link>
                        <span className="text-sm text-[hsl(var(--muted-foreground))] truncate hidden sm:block">
                            {editId ? 'Edit Post' : 'New Post'}
                        </span>
                    </div>

                    {/* View mode */}
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-[hsl(var(--muted))]/20 border border-[hsl(var(--border))]">
                        {([
                            { mode: 'edit' as ViewMode, icon: EyeOff, label: 'Write' },
                            { mode: 'split' as ViewMode, icon: SplitSquareHorizontal, label: 'Split' },
                            { mode: 'preview' as ViewMode, icon: Eye, label: 'Preview' },
                        ]).map(({ mode, icon: Icon, label }) => (
                            <button key={mode} onClick={() => setViewMode(mode)} title={label}
                                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${viewMode === mode
                                    ? 'bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] shadow-sm'
                                    : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'}`}>
                                <Icon className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">{label}</span>
                            </button>
                        ))}
                    </div>

                    <button onClick={handlePublishClick}
                        className="shrink-0 flex items-center gap-2 px-4 py-2 bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] rounded-lg font-medium text-sm hover:opacity-90 transition-all">
                        <Send className="w-4 h-4" />
                        <span className="hidden sm:inline">{editId ? 'Update' : 'Publish'}</span>
                    </button>
                </div>
            </header>

            {/* ── Error ── */}
            <AnimatePresence>
                {errorMessage && (
                    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        className="mx-4 md:mx-6 mt-3 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center justify-between text-sm">
                        <span>{errorMessage}</span>
                        <button onClick={() => setErrorMessage('')} className="ml-3 shrink-0">
                            <X className="w-4 h-4" />
                        </button>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ── Body ── */}
            <div className="flex flex-1 overflow-hidden" style={{ height: 'calc(100vh - 61px)' }}>

                {/* Edit pane */}
                {viewMode !== 'preview' && (
                    <div className={`flex flex-col overflow-hidden ${viewMode === 'split' ? 'w-1/2 border-r border-[hsl(var(--border))]' : 'flex-1'}`}>
                        <div className="flex-1 overflow-y-auto px-4 md:px-8 lg:px-14 pt-6 pb-4">

                            {/* Cover image */}
                            <CoverImagePicker
                                value={formData.coverImage}
                                onChange={url => update('coverImage', url)}
                            />

                            {/* Title */}
                            <input
                                type="text"
                                value={formData.title}
                                onChange={e => update('title', e.target.value)}
                                placeholder="शीर्षक / Title…"
                                className="w-full text-3xl md:text-4xl font-heading font-bold bg-transparent border-none outline-none placeholder:text-[hsl(var(--muted-foreground))]/40 hindi leading-tight mb-4"
                                style={{ fontFamily: "'Noto Serif Devanagari', 'Cormorant Garamond', serif" }}
                            />

                            {/* Quill */}
                            <QuillEditor
                                value={formData.content}
                                onChange={html => update('content', html)}
                                placeholder="यहाँ लिखना शुरू करें… / Start writing here…"
                            />
                        </div>

                        {/* Status bar */}
                        <div className="shrink-0 flex items-center justify-between px-4 md:px-8 py-2 border-t border-[hsl(var(--border))] text-xs text-[hsl(var(--muted-foreground))] bg-[hsl(var(--background))]/80">
                            <span>{wordCount.toLocaleString()} words · {calculateReadingTime(formData.content)} min read</span>
                            <span className="hidden sm:block">Ctrl+S → Publish</span>
                        </div>
                    </div>
                )}

                {/* Preview pane */}
                {viewMode !== 'edit' && (
                    <div className={`overflow-hidden ${viewMode === 'split' ? 'w-1/2' : 'flex-1'}`}>
                        <PreviewPane />
                    </div>
                )}
            </div>

            {/* ── Publish modal ── */}
            <AnimatePresence>
                {showPublishModal && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                        <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="w-full max-w-lg bg-[hsl(var(--background))] rounded-xl shadow-2xl border border-[hsl(var(--border))] overflow-hidden">

                            <div className="flex items-center justify-between px-6 py-4 border-b border-[hsl(var(--border))]">
                                <div>
                                    <h2 className="text-lg font-heading font-bold">Post Settings</h2>
                                    <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">Review details before saving</p>
                                </div>
                                <button onClick={() => setShowPublishModal(false)} className="p-1.5 rounded-lg hover:bg-[hsl(var(--muted))]/30">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                                {/* Category */}
                                <div>
                                    <label className="block text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1.5 uppercase tracking-wide">
                                        Category (श्रेणी)
                                    </label>
                                    <input type="text" value={formData.category}
                                        onChange={e => update('category', e.target.value)}
                                        placeholder="e.g., संस्कृति, इतिहास, कविता"
                                        className="w-full px-3 py-2.5 text-sm bg-[hsl(var(--input))] border border-[hsl(var(--border))] rounded-lg focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring))]" />
                                </div>

                                {/* Tags */}
                                <div>
                                    <label className="block text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1.5 uppercase tracking-wide">
                                        Tags — comma separated
                                    </label>
                                    <input type="text" value={formData.tags}
                                        onChange={e => update('tags', e.target.value)}
                                        placeholder="tag1, tag2, tag3"
                                        className="w-full px-3 py-2.5 text-sm bg-[hsl(var(--input))] border border-[hsl(var(--border))] rounded-lg focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring))]" />
                                    {formData.tags && (
                                        <div className="flex flex-wrap gap-1.5 mt-2">
                                            {formData.tags.split(',').map(t => t.trim()).filter(Boolean).map(tag => (
                                                <span key={tag} className="px-2 py-0.5 text-xs rounded-full bg-[hsl(var(--muted))]/40 text-[hsl(var(--muted-foreground))]">
                                                    {tag}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Excerpt */}
                                <div>
                                    <label className="block text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1.5 uppercase tracking-wide">
                                        Excerpt (सारांश) — optional
                                    </label>
                                    <textarea value={formData.excerpt}
                                        onChange={e => update('excerpt', e.target.value)}
                                        placeholder="Brief description for previews and SEO…"
                                        className="w-full px-3 py-2.5 text-sm bg-[hsl(var(--input))] border border-[hsl(var(--border))] rounded-lg focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring))] resize-none"
                                        rows={3} />
                                </div>

                                {/* Cover preview */}
                                {formData.coverImage && (
                                    <div>
                                        <label className="block text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1.5 uppercase tracking-wide">Cover</label>
                                        <img src={formData.coverImage} alt="cover"
                                            className="w-full h-24 object-cover rounded-lg border border-[hsl(var(--border))]" />
                                    </div>
                                )}

                                {/* Toggle switches */}
                                <div className="flex items-center gap-6 pt-1">
                                    {([
                                        { key: 'published' as const, label: 'Publish Now' },
                                        { key: 'featured' as const, label: 'Featured' },
                                    ]).map(({ key, label }) => (
                                        <label key={key} className="flex items-center gap-2.5 cursor-pointer select-none">
                                            <button role="switch" aria-checked={formData[key]}
                                                onClick={() => update(key, !formData[key])}
                                                className={`relative inline-flex items-center rounded-full transition-colors focus:outline-none ${formData[key] ? 'bg-[hsl(var(--primary))]' : 'bg-[hsl(var(--muted))]'}`}
                                                style={{ width: 40, height: 22 }}>
                                                <span className={`inline-block bg-white rounded-full shadow transition-transform`}
                                                    style={{ width: 18, height: 18, transform: formData[key] ? 'translateX(19px)' : 'translateX(2px)' }} />
                                            </button>
                                            <span className="text-sm font-medium">{label}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 px-6 py-4 border-t border-[hsl(var(--border))] bg-[hsl(var(--muted))]/10">
                                <button onClick={() => setShowPublishModal(false)}
                                    className="px-4 py-2 text-sm font-medium border border-[hsl(var(--border))] rounded-lg hover:bg-[hsl(var(--muted))]/30 transition-colors">
                                    Cancel
                                </button>
                                <button onClick={handleSave} disabled={isSaving}
                                    className="flex items-center gap-2 px-5 py-2 text-sm font-medium bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] rounded-lg hover:opacity-90 disabled:opacity-50 transition-all">
                                    {isSaving ? <Loader2 className="w-4 h-4 animate-spin" />
                                        : saveStatus === 'saved' ? <Check className="w-4 h-4" />
                                        : <Save className="w-4 h-4" />}
                                    {isSaving ? 'Saving…' : saveStatus === 'saved' ? 'Saved!' : editId ? 'Update Post' : 'Save & Publish'}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ── Quill theme overrides (scoped) ── */}
            <style>{`
                /* Make Quill fill its wrapper */
                .quill-container {
                    display: flex;
                    flex-direction: column;
                    min-height: 400px;
                }
                .quill-container .ql-toolbar.ql-snow {
                    border: 1px solid hsl(var(--border));
                    border-radius: 0.5rem 0.5rem 0 0;
                    background: hsl(var(--background));
                    padding: 6px 8px;
                    flex-wrap: wrap;
                }
                .quill-container .ql-container.ql-snow {
                    border: 1px solid hsl(var(--border));
                    border-top: none;
                    border-radius: 0 0 0.5rem 0.5rem;
                    background: hsl(var(--background));
                    font-size: 1.1rem;
                    line-height: 1.8;
                    flex: 1;
                    font-family: 'Noto Serif Devanagari', 'Spectral', serif;
                }
                .quill-container .ql-editor {
                    min-height: 360px;
                    padding: 16px 20px;
                    color: hsl(var(--foreground));
                }
                .quill-container .ql-editor.ql-blank::before {
                    color: hsl(var(--muted-foreground));
                    opacity: 0.5;
                    font-style: italic;
                    font-family: 'Noto Serif Devanagari', 'Spectral', serif;
                }
                /* Toolbar icon colours */
                .quill-container .ql-toolbar .ql-stroke { stroke: hsl(var(--foreground)); }
                .quill-container .ql-toolbar .ql-fill  { fill:   hsl(var(--foreground)); }
                .quill-container .ql-toolbar .ql-picker-label { color: hsl(var(--foreground)); }
                .quill-container .ql-toolbar button:hover .ql-stroke,
                .quill-container .ql-toolbar button.ql-active .ql-stroke { stroke: hsl(var(--primary)); }
                .quill-container .ql-toolbar button:hover .ql-fill,
                .quill-container .ql-toolbar button.ql-active .ql-fill  { fill: hsl(var(--primary)); }
                .quill-container .ql-toolbar button:hover,
                .quill-container .ql-toolbar button.ql-active {
                    background: hsl(var(--muted) / 0.3);
                    border-radius: 4px;
                }
                /* Picker dropdown */
                .quill-container .ql-picker-options {
                    background: hsl(var(--background));
                    border: 1px solid hsl(var(--border));
                    border-radius: 0.5rem;
                    box-shadow: 0 4px 20px rgba(0,0,0,0.12);
                }
                .quill-container .ql-picker-item:hover { color: hsl(var(--primary)); }
                /* Editor content */
                .quill-container .ql-editor h1,
                .quill-container .ql-editor h2,
                .quill-container .ql-editor h3 {
                    font-family: 'Noto Serif Devanagari', 'Cormorant Garamond', serif;
                    font-weight: 700;
                    color: hsl(var(--foreground));
                    margin: 1.2em 0 0.5em;
                }
                .quill-container .ql-editor h1 { font-size: 2rem; }
                .quill-container .ql-editor h2 { font-size: 1.6rem; }
                .quill-container .ql-editor h3 { font-size: 1.3rem; }
                .quill-container .ql-editor p  { margin-bottom: 0.75em; }
                .quill-container .ql-editor a  { color: hsl(var(--primary)); text-decoration: underline; }
                .quill-container .ql-editor blockquote {
                    border-left: 4px solid hsl(var(--accent));
                    padding-left: 1rem;
                    margin: 1.5em 0;
                    color: hsl(var(--muted-foreground));
                    font-style: italic;
                }
                .quill-container .ql-editor pre.ql-syntax {
                    background: hsl(var(--muted) / 0.3);
                    border: 1px solid hsl(var(--border));
                    border-radius: 0.5rem;
                    padding: 1rem;
                    font-size: 0.9rem;
                    overflow-x: auto;
                }
                .quill-container .ql-editor img {
                    max-width: 100%;
                    border-radius: 0.75rem;
                    margin: 1rem 0;
                }
                .quill-container .ql-editor ul,
                .quill-container .ql-editor ol {
                    padding-left: 1.5em;
                    margin-bottom: 0.75em;
                }
                /* Tooltip */
                .ql-tooltip { z-index: 9999 !important; }
            `}</style>
        </main>
    );
}
