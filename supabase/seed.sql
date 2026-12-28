-- Local development only. Never run this against a shared or live project: the money is pretend.
update public.platform_settings set value = '"sandbox"' where key = 'payment_mode';
update public.platform_settings set value = '{"bank": "Test Bank", "number": "0000000000", "name": "Private Network Test"}' where key = 'receiving_bank';
update public.platform_settings set value = '"+2348000000000"' where key = 'top_up_whatsapp';
-- Matches CLICK_KEY in .env.example. In production the key is random and secret.
insert into private.click_key (key_hash) values (sha256(convert_to('local-click-key-0000000000000000000000000000', 'UTF8')));
