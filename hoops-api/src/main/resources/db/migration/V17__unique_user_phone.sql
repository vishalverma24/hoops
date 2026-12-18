-- One phone number per account, like emails. If two accounts share a number, the older account keeps it.
update app_user u set phone = null
 where u.phone is not null
   and exists (select 1 from app_user o
                where o.phone = u.phone
                  and (o.created_at < u.created_at or (o.created_at = u.created_at and o.id < u.id)));
create unique index if not exists app_user_phone_uq on app_user (phone) where phone is not null;
