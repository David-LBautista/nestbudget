import { useCallback, useEffect, useState } from 'react';

import { getHouseholdContext, friendlyError } from '@/lib/household';
import { supabase } from '@/lib/supabase';

export type HouseholdMember = { household_id: string; user_id: string; display_name: string; color: string; pay_day: number | null };

export function useHousehold() {
  const [householdId, setHouseholdId] = useState('');
  const [userId, setUserId] = useState('');
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const context = await getHouseholdContext();
      if (!context) {
        setHouseholdId('');
        setUserId('');
        setMembers([]);
        setInviteCode('');
        return;
      }
      const [membersResult, householdResult] = await Promise.all([
        supabase.from('household_members').select('household_id, user_id, display_name, color, pay_day').eq('household_id', context.householdId),
        supabase.from('households').select('invite_code').eq('id', context.householdId).maybeSingle(),
      ]);
      if (membersResult.error) throw membersResult.error;
      if (householdResult.error) throw householdResult.error;
      setHouseholdId(context.householdId);
      setUserId(context.userId);
      setMembers(membersResult.data ?? []);
      setInviteCode(householdResult.data?.invite_code ?? '');
    } catch (loadError) {
      setError(friendlyError(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  return { householdId, userId, members, inviteCode, loading, error, reload };
}
