import type { UserRepository } from "./users.repository.js";
import { AppError } from "../../errors/app-error.js";


export class UserService {
    constructor(private readonly userRepository: UserRepository) {} 

    async findUser(userId: string){
        const user = await this.userRepository.findUserById(userId);

        if(!user){
            throw new AppError (404, "User not found")
        }
        return user;

    }

    async userAll(){
        const user = await this.userRepository.findAllUsers();
        
        return user;
    }
    
}