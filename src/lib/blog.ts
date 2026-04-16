'use client';

import { getSupabaseClient } from './supabase/client';

export interface BlogPost {
    id?: string;
    title: string;
    titleHindi?: string;
    slug: string;
    content: string;
    excerpt: string;
    coverImage?: string;
    category: string;
    tags: string[];
    published: boolean;
    featured: boolean;
    createdAt: Date;
    updatedAt: Date;
    readingTime: number;
    likes?: number;
}

export interface BlogPostSummary {
    id: string;
    title: string;
    titleHindi?: string;
    slug: string;
    excerpt: string;
    category: string;
    tags: string[];
    published: boolean;
    featured: boolean;
    createdAt: Date;
    readingTime: number;
}

export interface Comment {
    id: string;
    author: string;
    content: string;
    createdAt: Date;
}

interface BlogRow {
    id: string;
    title: string;
    title_hindi: string | null;
    slug: string;
    content: string;
    excerpt: string;
    cover_image: string | null;
    category: string;
    tags: string[] | null;
    published: boolean;
    featured: boolean;
    created_at: string;
    updated_at: string;
    reading_time: number;
    likes: number;
    source_url: string | null;
}

interface BlogInsertRow {
    title: string;
    title_hindi?: string;
    slug: string;
    content: string;
    excerpt: string;
    cover_image?: string;
    category: string;
    tags: string[];
    published: boolean;
    featured: boolean;
    created_at?: string;
    updated_at?: string;
    reading_time: number;
    likes?: number;
    source_url?: string;
}

interface CommentRow {
    id: string;
    blog_id: string;
    author: string;
    content: string;
    created_at: string;
}

const mapBlogRowToPost = (row: BlogRow): BlogPost => ({
    id: row.id,
    title: row.title,
    titleHindi: row.title_hindi ?? undefined,
    slug: row.slug,
    content: row.content,
    excerpt: row.excerpt,
    coverImage: row.cover_image ?? undefined,
    category: row.category,
    tags: row.tags ?? [],
    published: row.published,
    featured: row.featured,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
    readingTime: row.reading_time,
    likes: row.likes,
});

const mapBlogRowToSummary = (row: BlogRow): BlogPostSummary => ({
    id: row.id,
    title: row.title,
    titleHindi: row.title_hindi ?? undefined,
    slug: row.slug,
    excerpt: row.excerpt,
    category: row.category,
    tags: row.tags ?? [],
    published: row.published,
    featured: row.featured,
    createdAt: new Date(row.created_at),
    readingTime: row.reading_time,
});

export const calculateReadingTime = (content: string): number => {
    const wordsPerMinute = 200;
    const wordCount = content.trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(wordCount / wordsPerMinute));
};

export const generateSlug = (title: string): string => {
    return title
        .toLowerCase()
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .trim();
};

function toInsertRow(post: Omit<BlogPost, 'id' | 'createdAt' | 'updatedAt'>): BlogInsertRow {
    return {
        title: post.title,
        title_hindi: post.titleHindi,
        slug: post.slug || generateSlug(post.title),
        content: post.content,
        excerpt: post.excerpt,
        cover_image: post.coverImage,
        category: post.category,
        tags: post.tags,
        published: post.published,
        featured: post.featured,
        reading_time: post.readingTime || calculateReadingTime(post.content),
        likes: post.likes ?? 0,
    };
}

function toUpdateRow(updates: Partial<BlogPost>): Partial<BlogInsertRow> {
    const next: Partial<BlogInsertRow> = {};
    if (updates.title !== undefined)      next.title       = updates.title;
    if (updates.titleHindi !== undefined) next.title_hindi = updates.titleHindi;
    if (updates.slug !== undefined)       next.slug        = updates.slug;
    if (updates.content !== undefined)    next.content     = updates.content;
    if (updates.excerpt !== undefined)    next.excerpt     = updates.excerpt;
    if (updates.coverImage !== undefined) next.cover_image = updates.coverImage;
    if (updates.category !== undefined)   next.category    = updates.category;
    if (updates.tags !== undefined)       next.tags        = updates.tags;
    if (updates.published !== undefined)  next.published   = updates.published;
    if (updates.featured !== undefined)   next.featured    = updates.featured;
    if (updates.likes !== undefined)      next.likes       = updates.likes;
    if (updates.content !== undefined) {
        next.reading_time = calculateReadingTime(updates.content);
    } else if (updates.readingTime !== undefined) {
        next.reading_time = updates.readingTime;
    }
    return next;
}

export const getPublishedPosts = async (limitCount?: number): Promise<BlogPost[]> => {
    const supabase = getSupabaseClient();
    let query = supabase
        .from('blogs')
        .select('*')
        .eq('published', true)
        .order('created_at', { ascending: false });
    if (limitCount) query = query.limit(limitCount);
    const { data, error } = await query;
    if (error) throw error;
    return ((data ?? []) as BlogRow[]).map(mapBlogRowToPost);
};

export const getPublishedPostSummaries = async (limitCount?: number): Promise<BlogPostSummary[]> => {
    const supabase = getSupabaseClient();
    let query = supabase
        .from('blogs')
        .select('*')
        .eq('published', true)
        .order('created_at', { ascending: false });
    if (limitCount) query = query.limit(limitCount);
    const { data, error } = await query;
    if (error) throw error;
    return ((data ?? []) as BlogRow[]).map(mapBlogRowToSummary);
};

export const getAllPosts = async (): Promise<BlogPost[]> => {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
        .from('blogs')
        .select('*')
        .order('created_at', { ascending: false });
    if (error) throw error;
    return ((data ?? []) as BlogRow[]).map(mapBlogRowToPost);
};

export const getFeaturedPosts = async (): Promise<BlogPost[]> => {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
        .from('blogs')
        .select('*')
        .eq('published', true)
        .eq('featured', true)
        .order('created_at', { ascending: false })
        .limit(3);
    if (error) throw error;
    return ((data ?? []) as BlogRow[]).map(mapBlogRowToPost);
};

export const getPostBySlug = async (slug: string): Promise<BlogPost | null> => {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
        .from('blogs')
        .select('*')
        .eq('slug', slug)
        .eq('published', true)
        .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return mapBlogRowToPost(data as BlogRow);
};

export const getPostById = async (id: string): Promise<BlogPost | null> => {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
        .from('blogs')
        .select('*')
        .eq('id', id)
        .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return mapBlogRowToPost(data as BlogRow);
};

export const getPostsByCategory = async (category: string): Promise<BlogPost[]> => {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
        .from('blogs')
        .select('*')
        .eq('published', true)
        .eq('category', category)
        .order('created_at', { ascending: false });
    if (error) throw error;
    return ((data ?? []) as BlogRow[]).map(mapBlogRowToPost);
};

export const createPost = async (post: Omit<BlogPost, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> => {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
        .from('blogs')
        .insert(toInsertRow(post))
        .select('id')
        .single();
    if (error) throw error;
    return (data as { id: string }).id;
};

export const updatePost = async (id: string, updates: Partial<BlogPost>): Promise<void> => {
    const supabase = getSupabaseClient();
    const { error } = await supabase
        .from('blogs')
        .update(toUpdateRow(updates))
        .eq('id', id);
    if (error) throw error;
};

export const deletePost = async (id: string): Promise<void> => {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('blogs').delete().eq('id', id);
    if (error) throw error;
};

export const getCategories = async (): Promise<string[]> => {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
        .from('blogs')
        .select('category')
        .eq('published', true);
    if (error) throw error;
    const categories = new Set((data ?? []).map((r: { category: string }) => r.category).filter(Boolean));
    return Array.from(categories);
};

export const searchPosts = async (searchTerm: string): Promise<BlogPost[]> => {
    const supabase = getSupabaseClient();
    const term = searchTerm.toLowerCase();
    const { data, error } = await supabase
        .from('blogs')
        .select('*')
        .eq('published', true)
        .or(`title.ilike.%${term}%,excerpt.ilike.%${term}%,content.ilike.%${term}%`);
    if (error) throw error;
    return ((data ?? []) as BlogRow[]).map(mapBlogRowToPost);
};

export const incrementLike = async (postId: string): Promise<number> => {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('increment_blog_like', { p_blog_id: postId });
    if (error) {
        console.error('Error incrementing like:', error);
        return 0;
    }
    return typeof data === 'number' ? data : 0;
};

export const addComment = async (postId: string, author: string, content: string): Promise<Comment | null> => {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
        .from('comments')
        .insert({ blog_id: postId, author, content })
        .select('id,author,content,created_at')
        .single();
    if (error) {
        console.error('Error adding comment:', error);
        return null;
    }
    const row = data as Pick<CommentRow, 'id' | 'author' | 'content' | 'created_at'>;
    return { id: row.id, author: row.author, content: row.content, createdAt: new Date(row.created_at) };
};

export const getComments = async (postId: string): Promise<Comment[]> => {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
        .from('comments')
        .select('id,author,content,created_at')
        .eq('blog_id', postId)
        .order('created_at', { ascending: false });
    if (error) {
        console.error('Error fetching comments:', error);
        return [];
    }
    return ((data ?? []) as Pick<CommentRow, 'id' | 'author' | 'content' | 'created_at'>[]).map(row => ({
        id: row.id,
        author: row.author,
        content: row.content,
        createdAt: new Date(row.created_at),
    }));
};
