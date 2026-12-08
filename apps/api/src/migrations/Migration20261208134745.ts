import { Migration } from '@mikro-orm/migrations';

export class Migration20261208134745 extends Migration {

  override async up (): Promise<void> {
    this.addSql('alter table `animal_species` add `wikidata_id` varchar(16) null, add `image_author` varchar(255) null, add `image_license` varchar(64) null, add `image_source_url` varchar(512) null;');
    this.addSql('alter table `animal_species` add unique `animal_species_wikidata_id_unique`(`wikidata_id`);');

    this.addSql('alter table `plant_species` add `wikidata_id` varchar(16) null, add `image_author` varchar(255) null, add `image_license` varchar(64) null, add `image_source_url` varchar(512) null;');
    this.addSql('alter table `plant_species` add unique `plant_species_wikidata_id_unique`(`wikidata_id`);');

    this.addSql('alter table `users` add `is_admin` tinyint(1) not null default false;');
  }

  override async down (): Promise<void> {
    this.addSql('alter table `animal_species` drop index `animal_species_wikidata_id_unique`;');
    this.addSql('alter table `animal_species` drop column `wikidata_id`, drop column `image_author`, drop column `image_license`, drop column `image_source_url`;');

    this.addSql('alter table `plant_species` drop index `plant_species_wikidata_id_unique`;');
    this.addSql('alter table `plant_species` drop column `wikidata_id`, drop column `image_author`, drop column `image_license`, drop column `image_source_url`;');

    this.addSql('alter table `users` drop column `is_admin`;');
  }

}
