-- Add call_log to message_kind for chat history logs
alter type public.message_kind add value if not exists 'call_log';
