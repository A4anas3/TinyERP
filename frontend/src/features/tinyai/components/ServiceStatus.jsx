import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { tinyAiService } from '@/services/tinyai';

export function ServiceStatus() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['tinyai', 'health'],
    queryFn: ({ signal }) => tinyAiService.health(signal),
    refetchInterval: 60_000,
  });
  if (isPending) return null;
  if (isError) return <Badge tone="danger">Offline</Badge>;
  if (data.dependencies?.erp === 'down') return <Badge tone="warning">ERP data unavailable</Badge>;
  if (data.dependencies?.llm === 'down') return <Badge tone="warning">AI model offline</Badge>;
  return <Badge tone="success">Online</Badge>;
}
