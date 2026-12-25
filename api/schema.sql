CREATE TABLE [dbo].[VolunteerServiceRecords] (
  [id] uniqueidentifier NOT NULL
    CONSTRAINT [DF_VolunteerServiceRecords_id] DEFAULT NEWSEQUENTIALID(),
  [owner_user_id] uniqueidentifier NOT NULL,
  [organization_name] nvarchar(120) NOT NULL,
  [volunteer_name] nvarchar(100) NOT NULL,
  [representative_name] nvarchar(100) NOT NULL,
  [event_name] nvarchar(120) NOT NULL,
  [event_date] date NOT NULL,
  [service_location] nvarchar(150) NOT NULL,
  [hours] decimal(6, 2) NOT NULL
    CONSTRAINT [CK_VolunteerServiceRecords_hours] CHECK ([hours] > 0 AND [hours] <= 9999),
  [service_notes] nvarchar(max) NOT NULL,
  [signature] nvarchar(max) NOT NULL,
  [submitted_at] datetimeoffset(7) NOT NULL,
  CONSTRAINT [PK_VolunteerServiceRecords] PRIMARY KEY CLUSTERED ([id])
);
GO

CREATE INDEX [IX_VolunteerServiceRecords_owner_history]
  ON [dbo].[VolunteerServiceRecords] ([owner_user_id], [event_date] DESC, [submitted_at] DESC);
GO
