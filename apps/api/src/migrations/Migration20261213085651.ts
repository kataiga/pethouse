import { Migration } from '@mikro-orm/migrations';

export class Migration20261213085651 extends Migration {

  override async up (): Promise<void> {
    this.addSql('alter table `routines` add `show_in_calendar` tinyint(1) not null default true;');
  }

  override async down (): Promise<void> {
    this.addSql('alter table `routines` drop column `show_in_calendar`;');
  }

}
