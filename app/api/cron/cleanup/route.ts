import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase';
import { subDays } from 'date-fns';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createAdminSupabaseClient();
  const ninetyDaysAgo = subDays(new Date(), 90).toISOString();

  // Find statements older than 90 days with file paths
  const { data: oldStatements } = await supabase
    .from('statements')
    .select('id, file_path')
    .lt('upload_at', ninetyDaysAgo)
    .not('file_path', 'is', null);

  let filesDeleted = 0;
  const errors: string[] = [];

  if (oldStatements?.length) {
    const filePaths = oldStatements.map(s => s.file_path).filter(Boolean) as string[];

    // Delete from storage
    if (filePaths.length > 0) {
      const { error: storageError } = await supabase.storage
        .from('statements')
        .remove(filePaths);

      if (!storageError) {
        // Null out file paths in DB
        await supabase
          .from('statements')
          .update({ file_path: null })
          .in('id', oldStatements.map(s => s.id));

        filesDeleted = filePaths.length;
      } else {
        errors.push(`Storage deletion failed: ${storageError.message}`);
      }
    }
  }

  // Run DB retention cleanup function
  const { data: cleanupResult } = await supabase.rpc('cleanup_old_data');

  return NextResponse.json({
    success: true,
    files_deleted: filesDeleted,
    db_cleanup: cleanupResult,
    errors,
    ran_at: new Date().toISOString(),
  });
}
