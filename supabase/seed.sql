-- Local development only. Never run this against a shared or live project: the money is pretend.
update public.platform_settings set value = '"sandbox"' where key = 'payment_mode';
update public.platform_settings set value = '{"bank": "Test Bank", "number": "0000000000", "name": "Private Network Test"}' where key = 'receiving_bank';
