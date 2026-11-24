CREATE TABLE `dataset_customer_profiles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`datasetId` int NOT NULL,
	`externalId` varchar(128) NOT NULL,
	`name` varchar(160),
	`email` varchar(320),
	`segment` varchar(96),
	`region` varchar(96),
	`lifecycleStage` varchar(96),
	`churned` varchar(24),
	`riskScore` decimal(5,2),
	`revenue` decimal(14,2),
	`orderCount` int NOT NULL DEFAULT 0,
	`firstObservedAt` timestamp,
	`lastObservedAt` timestamp,
	`primarySignal` varchar(255),
	`sourceRecordCount` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `dataset_customer_profiles_id` PRIMARY KEY(`id`),
	CONSTRAINT `dataset_customer_profiles_dataset_external_unique` UNIQUE(`datasetId`,`externalId`)
);
--> statement-breakpoint
CREATE TABLE `dataset_rows` (
	`id` int AUTO_INCREMENT NOT NULL,
	`datasetId` int NOT NULL,
	`rowIndex` int NOT NULL,
	`dataJson` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `dataset_rows_id` PRIMARY KEY(`id`),
	CONSTRAINT `dataset_rows_dataset_row_unique` UNIQUE(`datasetId`,`rowIndex`)
);
--> statement-breakpoint
CREATE TABLE `datasets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ownerOpenId` varchar(64) NOT NULL,
	`name` varchar(180) NOT NULL,
	`fileKey` varchar(512) NOT NULL,
	`fileUrl` varchar(768) NOT NULL,
	`fileType` varchar(120) NOT NULL,
	`status` enum('profiling','ready_for_mapping','confirmed','failed','archived') NOT NULL DEFAULT 'profiling',
	`rowCount` int NOT NULL DEFAULT 0,
	`columnProfileJson` text,
	`mappingJson` text,
	`qualityReportJson` text,
	`readinessJson` text,
	`activeAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `datasets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `dataset_customer_profiles_dataset_idx` ON `dataset_customer_profiles` (`datasetId`);--> statement-breakpoint
CREATE INDEX `dataset_customer_profiles_risk_idx` ON `dataset_customer_profiles` (`datasetId`,`riskScore`);--> statement-breakpoint
CREATE INDEX `dataset_rows_dataset_idx` ON `dataset_rows` (`datasetId`);--> statement-breakpoint
CREATE INDEX `datasets_owner_status_idx` ON `datasets` (`ownerOpenId`,`status`);