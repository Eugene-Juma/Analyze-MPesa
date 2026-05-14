import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { createAdminSupabaseClient, logAuditAction } from '@/lib/supabase';
import { getUploadRateLimiter, checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { getIP } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  // Rate limit uploads
  const limiter = getUploadRateLimiter();
  const { blocked, reset } = await checkRateLimit(limiter, session.userId);
  if (blocked) return rateLimitResponse(reset);

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const password = formData.get('password') as string | null;

    if (!file || !password) {
      return NextResponse.json({ success: false, error: 'File and password are required' }, { status: 400 });
    }

    if (file.type !== 'application/pdf') {
      return NextResponse.json({ success: false, error: 'Only PDF files are accepted' }, { status: 400 });
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ success: false, error: 'File size cannot exceed 10MB' }, { status: 400 });
    }

    if (!/^\d{6}$/.test(password)) {
      return NextResponse.json({ success: false, error: 'Password must be exactly 6 digits' }, { status: 400 });
    }

    const supabase = createAdminSupabaseClient();
    const fileBuffer = Buffer.from(await file.arrayBuffer());

    // Upload encrypted PDF to Supabase Storage
    const filePath = `${session.userId}/${Date.now()}_${file.name.replace(/[^a-z0-9._-]/gi, '_')}`;

    const { error: uploadError } = await supabase.storage
      .from('statements')
      .upload(filePath, fileBuffer, {
        contentType: 'application/pdf',
        upsert: false,
      });

    if (uploadError) {
      console.error('Storage upload error:', uploadError);
      return NextResponse.json({ success: false, error: 'Failed to store file' }, { status: 500 });
    }

    // Create statement record with 'pending' status
    const { data: statement, error: dbError } = await supabase
      .from('statements')
      .insert({
        user_id: session.userId,
        filename: file.name,
        file_path: filePath,
        file_size: file.size,
        status: 'pending',
      })
      .select()
      .single();

    if (dbError || !statement) {
      await supabase.storage.from('statements').remove([filePath]);
      return NextResponse.json({ success: false, error: 'Failed to create statement record' }, { status: 500 });
    }

    await logAuditAction({
      userId: session.userId,
      action: 'statement_uploaded',
      resourceType: 'statement',
      resourceId: statement.id,
      ipAddress: getIP(req),
      deviceHash: session.deviceHash,
      metadata: { filename: file.name, size: file.size },
    });

    // Trigger processing in background (non-blocking)
    const processUrl = `${process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL}/api/statements/${statement.id}/process`;
    fetch(processUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': process.env.CRON_SECRET || '',
      },
      body: JSON.stringify({ password }),
    }).catch(err => console.error('Process trigger failed:', err));

    return NextResponse.json({
      success: true,
      data: { statementId: statement.id, status: 'pending' },
      message: 'Statement uploaded and processing started',
    }, { status: 201 });

  } catch (err) {
    console.error('Upload error:', err);
    return NextResponse.json({ success: false, error: 'Upload failed' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createAdminSupabaseClient();
  const { data: statements, error } = await supabase
    .from('statements')
    .select('id, filename, period_start, period_end, total_transactions, total_in, total_out, closing_balance, status, upload_at, processed_at')
    .eq('user_id', session.userId)
    .order('upload_at', { ascending: false });

  if (error) {
    return NextResponse.json({ success: false, error: 'Failed to fetch statements' }, { status: 500 });
  }

  return NextResponse.json({ success: true, data: statements });
}
